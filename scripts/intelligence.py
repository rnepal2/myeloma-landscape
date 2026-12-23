"""Deterministic snapshot comparison. No clinical inference from titles or enrollment."""

from __future__ import annotations

import hashlib
import json
import re
import sys
import time
from datetime import date
from urllib.parse import urlsplit

if __package__:
    from . import clinical_sources as src
else:
    import clinical_sources as src

MONITOR = json.loads((src.CONFIG / "monitor.json").read_text())
REVIEW = src.REVIEW
ACTIVE = {"RECRUITING", "NOT_YET_RECRUITING", "ACTIVE_NOT_RECRUITING", "ENROLLING_BY_INVITATION"}


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()[:16]


def load(folder, name, default=None):
    path = folder / (name + ".json")
    return json.loads(path.read_text()) if path.exists() else default


def relevant(t):
    return (
        t["studyType"] == "INTERVENTIONAL"
        and set(t["phases"]) & {"PHASE2", "PHASE3"}
        and re.search(r"myeloma|\b(?:RRMM|NDMM)\b", t["title"], re.I)
        and any(i["type"] in ("DRUG", "BIOLOGICAL", "COMBINATION_PRODUCT") for i in t["interventions"])
    )


def enrich(folder, previous, trials, now, table_parser, read=src.read_bytes):
    old = load(previous, "records", {})
    records = {k: dict(old.get(k, {})) for k in ("studies", "labels", "obligations", "documents")}
    issues = []
    outages = {}

    def attempt(target, uid, url, parse):
        host = urlsplit(url).hostname
        try:
            if outages.get(host, 0) >= 3:
                raise ConnectionError("further requests deferred after repeated transport failures")
            time.sleep(0.55)
            data = read(url)
            outages[host] = 0
            value = parse(data)
            prior = records[target].get(uid)
            if prior and target == "studies":
                src.check(value["date"] >= prior["date"], "registry revision moved backwards")
                src.check(not prior["outcomes"] or value["outcomes"], "posted outcomes disappeared")
                src.check(
                    not prior.get("eligibility") or value["eligibility"], "prior lines no longer explicit"
                )
            if prior and target == "labels":
                src.check(
                    value["version"] > prior["version"] and value["assetId"] == prior["assetId"],
                    "SPL regressed or changed asset",
                )
            records[target][uid] = dict(value, checkedAt=now)
        except (
            OSError,
            ValueError,
            TypeError,
            KeyError,
            AttributeError,
            IndexError,
            src.ET.ParseError,
        ) as exc:
            if isinstance(exc, OSError):
                outages[host] = outages.get(host, 0) + 1
            state = "unavailable" if isinstance(exc, OSError) else "pending review"
            issues.append(dict(id=uid, status=state, source=url, retained=uid in records[target]))
            reason = str(exc)[:160] if isinstance(exc, ValueError) else type(exc).__name__
            print(f"::warning::{target}/{uid} {state} ({reason}). Check {url}", file=sys.stderr)

    def parse_table(data):
        parser = table_parser()
        parser.feed(data.decode("utf8"))
        items = src.parse_obligations(parser.full_rows)
        prior = records["obligations"].get("FDA", {}).get("items", {})
        src.check(len(items) >= len(prior) * 0.5, "FDA requirement coverage collapsed")
        return {"items": items, "source": src.AA_URL}

    attempt("obligations", "FDA", src.AA_URL, parse_table)
    for doc in MONITOR["documents"]:

        def verify(data, doc=doc):
            src.check(
                data.startswith(b"%PDF") and hashlib.sha256(data).hexdigest() == doc["sha256"],
                "changed FDA document",
            )
            return doc

        attempt("documents", doc["id"], doc["url"], verify)

    labels = load(folder, "market-context")["dailyMedLabels"]
    for label in labels:
        uid = label["setId"]
        if label["title"].split(" (")[0].lower() not in src.ALIASES:
            continue
        if records["labels"].get(uid, {}).get("version") != label["version"]:
            attempt(
                "labels",
                uid,
                src.SPL_URL + uid + ".xml",
                lambda data, label=label: src.parse_label(data, label),
            )

    prev = {t["nctId"]: t for t in load(previous, "trials", [])}
    priority = MONITOR["priorityTrials"]
    queue = []
    for nct, t in trials.items():
        accepted = records["studies"].get(nct)
        if (
            accepted
            and accepted["date"] == t["lastUpdated"]
            and bool(accepted["outcomes"]) == t["hasResults"]
        ):
            continue
        mapped = any(
            src.key(x["canonicalName"]) in src.ALIASES or src.matches(x["name"]) for x in t["interventions"]
        )
        if not (
            accepted
            or nct in priority
            or mapped
            and relevant(t)
            and (t["hasResults"] or "PHASE3" in t["phases"])
        ):
            continue
        new_results = t["hasResults"] and not prev.get(nct, {}).get("hasResults", True)
        rank = 0 if new_results else 1 if nct in priority or accepted else 2 if "PHASE3" in t["phases"] else 3
        queue.append((rank, -date.fromisoformat(t["lastUpdated"]).toordinal(), nct))
    # A failed study must not monopolize the entire weekly allowance.
    failed = set(old.get("retry", []))
    # Revisit a few failed extractions on every run even with a long backfill.
    retries = sorted(item for item in queue if item[2] in failed)[:3]
    queue = sorted(queue, key=lambda item: (item[0] != 0, item not in retries, item[2] in failed, *item))
    budget = 20
    for _, _, nct in queue[:budget]:
        attempt(
            "studies",
            nct,
            src.CT_URL + nct,
            lambda data, nct=nct: src.parse_study(json.loads(data), trials[nct]),
        )
    deferred = {nct for _, _, nct in queue[budget:]}
    retry = {x["id"] for x in issues} & set(trials) | (failed & deferred)
    for nct in sorted(failed & deferred):
        issues.append(
            dict(id=nct, status="pending review", source=src.CT_URL + nct, retained=nct in records["studies"])
        )
    records["retry"] = sorted(retry)
    records["queued"] = len(deferred)
    for nct, study in records["studies"].items():
        study["stale"] = nct not in trials or nct in deferred or nct in retry
    for uid, label in records["labels"].items():
        label["stale"] = not any(x["setId"] == uid and x["version"] == label["version"] for x in labels)
    return records, issues


def trial_lines(studies, trials):
    for nct, s in studies.items():
        trial = trials.get(nct)
        if (
            s["stale"]
            or not trial
            or "PHASE3" not in trial["phases"]
            or not s["eligibility"]
            or trial["status"] not in ACTIVE
            or s["design"].get("allocation") != "RANDOMIZED"
            or any(i["nct"] == nct for i in REVIEW["indications"])
        ):
            continue
        # Require a named experimental intervention that is present in the title.
        # A comparator or a shared backbone alone cannot anchor a regimen.
        arms = s["arms"]
        for index, arm in enumerate(arms):
            if arm["role"] != "EXPERIMENTAL" or len(arms) < 2:
                continue
            shared = {i for other in arms if other != arm for i in src.matches(" ".join(other["drugs"]))}
            hits = [
                i
                for i in src.matches(s["name"])
                if i in src.matches(" ".join(arm["drugs"])) and i not in shared
            ]
            if not hits or (not any(x in src.matches(arm["name"]) for x in hits) and len(hits) != 1):
                continue
            aid = next((x for x in hits if x in src.matches(arm["name"])), hits[0])
            if src.ASSETS[aid]["name"].lower() not in s["name"].lower():
                continue
            yield dict(
                id=f"{nct}-{index}",
                assetId=aid,
                nct=nct,
                source=s["source"],
                date=s["date"],
                regimen=arm["name"],
                status="Phase 3 study",
                priorCD38="Unknown",
                lenRefractory="Unknown",
                **s["eligibility"],
            )


def publication_key(pub):
    doi = re.sub(r"^(https?://(dx\.)?doi.org/|doi:\s*)", "", (pub.get("doi") or "").lower().strip())
    return doi or "pmid:" + pub["pmid"]


def compare(folder, previous, trials, records, issues, now):
    prior = load(previous, "intelligence", {})
    previous_records = load(previous, "records", {})
    baseline = load(previous, "summary", {}).get("generatedAt")
    history = {e["id"]: e for e in prior.get("history", [])}
    current = []
    today = now[:10]

    def add(uid, kind, when, title, detail, source, assets=(), nct=None, eligible=True, observed=None):
        if uid in history or not when or when > today:
            return
        event = dict(
            id=uid,
            kind=kind,
            date=src.iso(when),
            observedAt=observed or now,
            title=title,
            detail=detail,
            source=source,
            assetIds=list(assets),
            nct=nct,
        )
        history[uid] = event
        if baseline and eligible:
            current.append(uid)

    def action(aid, when):
        return f"fda:{aid}:{when}"

    for row in REVIEW["indications"]:
        if row["status"] == "Phase 3 study":
            continue
        aid, when = row["assetId"], row["date"]
        rows = [
            i
            for i in REVIEW["indications"]
            if i["assetId"] == aid and i["date"] == when and i["status"] != "Phase 3 study"
        ]
        title = src.ASSETS[aid]["name"] + (
            " · accelerated approval" if row["status"] == "Accelerated" else " · FDA approval"
        )
        detail = (
            row["population"]
            if len(rows) == 1
            else "Indications for "
            + ", ".join(dict.fromkeys(i["regimen"] for i in rows))
            + ". See individual prior-therapy requirements."
        )
        add(
            action(aid, when),
            "FDA decision",
            when,
            title,
            detail,
            row["source"],
            [aid],
            row["nct"],
            eligible=bool(baseline and when >= baseline[:10]),
        )
    for study in REVIEW["clinicalStudies"]:
        if "pubmed.ncbi.nlm.nih.gov" in study["source"]:
            pmid = study["source"].split("/")[-2]
            add(
                "pmid:" + pmid,
                "Publication",
                study["date"],
                study["name"],
                study["population"],
                study["source"],
                [study["assetId"]],
                study["nct"],
                bool(baseline and study["date"] >= baseline[:10]),
            )

    before = load(previous, "regulatory", [])
    for item in load(folder, "regulatory"):
        ids = src.matches(item["title"])
        uid = action(ids[0] if ids else item["id"], item["date"])
        if uid in history or any(
            x["sourceUrl"] == item["sourceUrl"] and x["date"] == item["date"] for x in before
        ):
            continue
        add(
            uid,
            "FDA notice",
            item["date"],
            item["title"],
            "Newly listed by FDA. Indication mapping pending review.",
            item["sourceUrl"],
            ids,
        )

    obligations = records["obligations"].get("FDA", {}).get("items", {})
    old_obligations = previous_records.get("obligations", {}).get("FDA", {}).get("items")
    for uid, row in obligations.items():
        aid = row["assetId"]
        ids = [aid] if aid else []
        old = (old_obligations or {}).get(uid)
        if old and old != row:
            add(
                f"pmr:{uid}:{digest(row)}",
                "FDA requirement",
                today,
                row["product"],
                "FDA requirement text or projected date changed. Review the current listing.",
                src.AA_URL,
                ids,
            )
        elif not old:
            add(
                action(aid or uid, row["date"]),
                "FDA accelerated approval",
                row["date"],
                row["product"],
                row["indication"],
                src.AA_URL,
                ids,
                eligible=old_obligations is not None or bool(baseline and row["date"] >= baseline[:10]),
            )
    for uid in (old_obligations or {}).keys() - obligations.keys():
        row = old_obligations[uid]
        add(
            f"missing:{uid}:{today}",
            "FDA listing",
            today,
            row["product"],
            "No longer in the ongoing table. Resolution is unverified.",
            src.AA_URL,
            [row["assetId"]] if row["assetId"] else [],
        )

    for uid, label in records["labels"].items():
        old = previous_records.get("labels", {}).get(uid)
        if old and not label["stale"] and old["text"] != label["text"]:
            aid = label["assetId"]
            if any(
                e["kind"].startswith("FDA")
                and aid in e["assetIds"]
                and abs((date.fromisoformat(label["published"]) - date.fromisoformat(e["date"])).days) <= 14
                for e in history.values()
            ):
                continue
            add(
                f"spl:{uid}:{label['version']}",
                "Label revision",
                label["published"],
                src.ASSETS[aid]["name"],
                "Indications section changed. Scope pending review.",
                label["source"],
                [aid],
            )

    old_trials = {t["nctId"]: t for t in load(previous, "trials", [])}
    for nct, t in trials.items():
        if not relevant(t) or not old_trials:
            continue
        old = old_trials.get(nct)
        study = records["studies"].get(nct, {})
        ids = [
            a
            for a in src.matches(t["title"])
            if a in {src.ALIASES.get(src.key(i["canonicalName"])) for i in t["interventions"]}
        ]
        when = t["lastUpdated"]
        phase3 = "PHASE3" in t["phases"]
        if not old:
            if not phase3 or nct in prior.get("missing", []) or not t.get("firstPosted"):
                continue
            kind, when = "Phase 3 registration", t["firstPosted"]
            detail = "Registry status · " + t["status"].replace("_", " ").lower()
            if study and not study["stale"]:
                detail += (
                    " · "
                    + study["design"].get("allocation", "Allocation unspecified").replace("_", " ").lower()
                )
        elif t["hasResults"] and not old["hasResults"]:
            kind, detail = (
                "Results posted",
                "Results first posted to the registry. See endpoints and analysis populations.",
            )
            if study.get("outcomes") and not study["stale"]:
                endpoints = [m["endpoint"] for m in study["outcomes"]]
                detail = (
                    "Primary outcome posted · " + endpoints[0]
                    if len(endpoints) == 1
                    else f"{len(endpoints)} primary outcomes posted."
                )
            when = study.get("resultsDate") or t.get("resultsFirstPosted")
            if not when:
                when, detail = t["lastUpdated"], "Results now listed. Date shown is the registry revision."
        elif old["status"] != t["status"] and (
            phase3 or t["status"] in {"TERMINATED", "SUSPENDED", "WITHDRAWN"}
        ):
            kind = "Phase 3 status" if phase3 else "Trial status"
            detail = " → ".join(x["status"].replace("_", " ").capitalize() for x in (old, t))
        elif phase3 and "PHASE3" not in old["phases"]:
            kind, detail = "Registry phase", "Phase 3 added to registered phases."
        elif (
            study.get("outcomes")
            and previous_records.get("studies", {}).get(nct, {}).get("outcomes")
            and study["outcomes"] != previous_records["studies"][nct]["outcomes"]
        ):
            kind, detail = (
                "Results revised",
                "Posted primary outcome fields changed. Review the revised registry values.",
            )
        else:
            continue
        sponsor = re.sub(r"\s+", " ", t["sponsor"]).strip()
        if kind == "Results posted" and old["status"] != t["status"]:
            detail += " Status changed to " + t["status"].replace("_", " ").lower() + "."
        add(
            f"{nct}:{kind}:{when}:{t['status']}",
            kind,
            when,
            t["title"],
            f"{detail} · {sponsor}",
            t["sourceUrl"],
            ids,
            nct,
        )

    old_pubs = load(previous, "evidence", {}).get("publications", [])
    seen = {publication_key(p) for p in old_pubs} | {"pmid:" + p["pmid"] for p in old_pubs}
    for p in load(folder, "evidence")["publications"]:
        pubkey = publication_key(p)
        pmid = "pmid:" + p["pmid"]
        if (
            pmid in history
            or not old_pubs
            or (pmid in seen or pubkey in seen)
            and not any(
                old["pmid"] == p["pmid"] and "types" in old and not old.get("ncts") and p.get("ncts")
                for old in old_pubs
            )
        ):
            continue
        if not any("Clinical Trial" in t or "Randomized Controlled Trial" in t for t in p.get("types", [])):
            continue
        ncts = [n for n in p["ncts"] if n in trials]
        if len(ncts) != 1:
            continue
        nct = ncts[0]
        ids = [
            aid
            for aid in src.matches(p["title"])
            if aid in {src.ALIASES.get(src.key(x["canonicalName"])) for x in trials[nct]["interventions"]}
        ]
        add(
            pubkey,
            "Trial publication",
            p.get("published") or p["date"],
            p["title"],
            "Newly indexed trial report. Publication date and study event may differ.",
            p["sourceUrl"],
            ids,
            nct,
        )

    missing = sorted((set(old_trials) | set(prior.get("missing", []))) - set(trials))
    ordered = sorted(history.values(), key=lambda e: (e["date"], e["id"]), reverse=True)
    # Retrying the same accepted snapshot must not erase its comparison.
    if baseline == now and prior:
        current = list(dict.fromkeys([*prior["current"], *current]))
        baseline = prior["baseline"]
    return dict(
        schema=1,
        generatedAt=now,
        baseline=baseline,
        current=current,
        history=ordered,
        missing=missing,
        issues=issues,
        queued=records["queued"],
        lines=list(trial_lines(records["studies"], trials)),
        studies=[
            {k: v for k, v in s.items() if k in ("nct", "assetIds", "resultsDate", "stale", "date")}
            for s in records["studies"].values()
        ],
        obligations=list(obligations.values()),
        reviewedAsOf=REVIEW["reviewedAsOf"],
    )


def build(folder, previous, now, table_parser, read=src.read_bytes):
    trials = {t["nctId"]: t for t in load(folder, "trials")}
    records, issues = enrich(folder, previous, trials, now, table_parser, read)
    brief = compare(folder, previous, trials, records, issues, now)
    for name, value in [("intelligence", brief), ("records", records)]:
        (folder / f"{name}.json").write_text(
            json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"
        )
    print(
        f"Intelligence: {len(brief['current'])} new events, {len(records['studies'])} study extracts, "
        f"{len(records['labels'])} SPL sections, {len(issues)} exceptions, {records['queued']} queued."
    )


def validate(payload):
    """Validate generated/source joins independently of whether a historic NCT is still indexed."""
    check = src.check
    brief, records = payload["intelligence"], payload["records"]
    trials = {t["nctId"]: t for t in payload["trials"]}
    for aid, asset in src.ASSETS.items():
        check(
            all(src.ALIASES[src.key(alias)] == aid for alias in asset["aliases"]), "ambiguous therapy alias"
        )
    check(
        brief["schema"] == 1 and brief["reviewedAsOf"] == REVIEW["reviewedAsOf"],
        "clinical schema or review mismatch",
    )
    as_of = src.iso(brief["generatedAt"][:10])
    check(brief["generatedAt"] >= payload["summary"]["generatedAt"], "intelligence predates registry")
    check(not brief["baseline"] or brief["baseline"] <= brief["generatedAt"], "reversed comparison")
    check(payload["sources"]["generatedAt"] == payload["summary"]["generatedAt"], "mixed snapshot versions")
    source_ids = [s["id"] for s in payload["sources"]["sources"]]
    check(
        len(source_ids) == 7
        and set(source_ids) == {"clinicaltrials", "fda", "pubmed", "nih", "dailymed", "ema", "shortages"},
        "incomplete source manifest",
    )
    for source in payload["sources"]["sources"]:
        check(
            source["status"] == "current" and source["lastSuccessAt"] == payload["sources"]["generatedAt"],
            "incomplete core refresh",
        )
    for t in trials.values():
        check(
            src.NCT.fullmatch(t["nctId"]) and isinstance(t["hasResults"], bool),
            "bad trial identity or results flag",
        )
    for group in [
        brief["history"],
        brief["lines"],
        brief["obligations"],
        payload["regulatory"],
        *[REVIEW[k] for k in ("clinicalAssets", "indications", "clinicalStudies", "obligations")],
    ]:
        check(len({x["id"] for x in group}) == len(group), "duplicate record identifier")
        for row in group:
            url = row.get("source", row.get("sourceUrl"))
            check(url and url.startswith("https://"), f"invalid source for {row['id']}")
            if "date" in row:
                src.iso(row["date"])
            if row.get("nct"):
                check(src.NCT.fullmatch(row["nct"]), "malformed NCT")
            if row.get("assetId"):
                check(row["assetId"] in src.ASSETS, "unresolved asset")
    check(all(x["id"] in src.ASSETS for x in REVIEW["clinicalAssets"]), "review/ontology mismatch")
    for row in REVIEW["indications"]:
        check(
            row["status"] in ("Approved", "Accelerated", "Phase 3 study")
            and row["population"]
            and 0 <= row["minPrior"] <= row.get("maxPrior", 99),
            "invalid reviewed indication",
        )
        if row["status"] != "Phase 3 study":
            check("fda.gov/" in row["source"], "US approval without FDA source")
    for study in REVIEW["clinicalStudies"]:
        check(
            study["population"]
            and study["results"]
            and all(r["endpoint"] and r["value"] and r["population"] for r in study["results"]),
            "incomplete reviewed result",
        )
    ids = {e["id"] for e in brief["history"]}
    check(
        len(set(brief["current"])) == len(brief["current"]) and set(brief["current"]) <= ids,
        "orphan/duplicate brief event",
    )
    for e in brief["history"]:
        check(
            e["title"]
            and e["detail"]
            and e["date"] <= e["observedAt"][:10] <= as_of
            and set(e["assetIds"]) <= src.ASSETS.keys(),
            "invalid event provenance",
        )
    check(brief["lines"] == list(trial_lines(records["studies"], trials)), "matrix cannot be reproduced")
    check(
        brief["obligations"] == list(records["obligations"].get("FDA", {}).get("items", {}).values()),
        "PMR mismatch",
    )
    exceptions = {i["id"] for i in brief["issues"]}
    check("FDA" in exceptions or brief["obligations"], "missing FDA requirements")
    for doc in MONITOR["documents"]:
        check(
            doc["id"] in exceptions or records["documents"][doc["id"]]["sha256"] == doc["sha256"],
            "unverified PDF",
        )
    check(
        len(brief["studies"]) == len(records["studies"])
        and {s["nct"] for s in brief["studies"]} == set(records["studies"]),
        "study index mismatch",
    )
    for row in brief["studies"]:
        check(all(records["studies"][row["nct"]][k] == v for k, v in row.items()), "study summary drift")
    for key, study in records["studies"].items():
        check(
            src.NCT.fullmatch(key)
            and key == study["nct"]
            and study["source"] == "https://clinicaltrials.gov/study/" + key,
            "study source mismatch",
        )
        check(study["assetIds"] and set(study["assetIds"]) <= src.ASSETS.keys(), "missing study assets")
        if not study["stale"]:
            check(
                key in trials
                and study["date"] == trials[key]["lastUpdated"]
                and bool(study["outcomes"]) == trials[key]["hasResults"],
                "study revision mismatch",
            )
        for m in study["outcomes"]:
            check(m["values"] and m["endpoint"] and m["timeFrame"] and m["units"], "missing primary measure")
            for v in m["values"]:
                check(
                    v["group"] and v["groupId"] and str(v["n"]).isdigit() and v["value"] not in ("", None),
                    "invalid result denominator or value",
                )
    versions = {l["setId"]: l["version"] for l in payload["market-context"]["dailyMedLabels"]}
    for uid, label in records["labels"].items():
        check(
            label["setId"] == uid
            and label["assetId"] in src.ASSETS
            and label["text"]
            and (label["stale"] or versions.get(uid) == label["version"]),
            "invalid label reference",
        )

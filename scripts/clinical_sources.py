"""Bounded source adapters. Keep units, populations and original group IDs together."""

from __future__ import annotations

import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime
from pathlib import Path
from urllib.error import HTTPError

CONFIG = Path(__file__).resolve().parents[1] / "config"
REVIEW = json.loads((CONFIG / "reviewed.json").read_text())
ONTOLOGY = json.loads((CONFIG / "ontology.json").read_text())["assets"]
AA_URL = "https://www.fda.gov/drugs/resources-information-approved-drugs/ongoing-cancer-accelerated-approvals"
CT_URL = "https://clinicaltrials.gov/api/v2/studies/"
SPL_URL = "https://dailymed.nlm.nih.gov/dailymed/services/v2/spls/"
NCT = re.compile(r"NCT[0-9]{8}")


def key(name):
    return re.sub("[^a-z0-9]+", "-", name.lower()).strip("-")


ASSETS = {key(a["name"]): a for a in ONTOLOGY}
ALIASES = {key(alias): aid for aid, a in ASSETS.items() for alias in [a["name"], *a["aliases"]]}


def matches(text):
    normalized = f"-{key(text)}-"
    positions = sorted(
        (normalized.index(f"-{alias}-"), aid) for alias, aid in ALIASES.items() if f"-{alias}-" in normalized
    )
    return list(dict.fromkeys(aid for _, aid in positions))


def read_bytes(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent": "MyelomaLandscape/1.0 (+https://myeloma-landscape.pages.dev/)"}
            )
            with urllib.request.urlopen(req, timeout=25) as response:
                return response.read()
        except OSError as exc:
            delay = 2**attempt
            if isinstance(exc, HTTPError):
                if exc.code not in (408, 429, 500, 502, 503, 504):
                    raise
                wait = exc.headers.get("Retry-After", "")
                if wait.isdigit():
                    delay = max(delay, int(wait))
            if attempt == 2 or delay > 90:
                raise
            time.sleep(delay)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def iso(value):
    return date.fromisoformat(value).isoformat()


def parse_obligations(rows):
    output = {}
    for cells in rows:
        if "multiple myeloma" not in " ".join(cells).lower():
            continue
        product, indication, approved, requirement, projected = cells
        check(product and indication and requirement, "incomplete PMR")
        approval = datetime.strptime(approved, "%m/%d/%Y").date().isoformat()
        due = datetime.strptime(projected, "%m/%d/%Y").date().isoformat() if projected else None
        ids = matches(product)
        aid = ids[0] if len(ids) == 1 else None
        pmr = re.match(r"([0-9-]+):", requirement)
        uid = f"{aid or key(product)}:{approval}:{pmr[1] if pmr else 'pmr'}"
        check(uid not in output, "ambiguous PMR identifier")
        output[uid] = dict(
            id=uid,
            product=product,
            assetId=aid,
            indication=indication,
            date=approval,
            requirement=requirement,
            projected=due,
            source=AA_URL,
        )
    check(output, "FDA ongoing approvals table missing")
    return output


def parse_label(data, label):
    doc = ET.fromstring(data)
    uid = doc.find("{*}setId").attrib["root"].lower()
    version = int(doc.find("{*}versionNumber").attrib["value"])
    effective = (
        datetime.strptime(doc.find("{*}effectiveTime").attrib["value"][:8], "%Y%m%d").date().isoformat()
    )
    check(uid == label["setId"].lower() and version == int(label["version"]), "SPL identity/version mismatch")
    sections = []
    for section in doc.iterfind(".//{*}section"):
        code = section.find("{*}code")
        if code is not None and code.get("code") == "34067-9":
            # The highlights excerpt restates the main indication, sometimes in
            # abbreviated form. Preserve full text and all numbered subsections.
            for parent in section.iter():
                for excerpt in parent.findall("{*}excerpt"):
                    parent.remove(excerpt)
            text = " ".join(" ".join(section.itertext()).split())
            if "myeloma" in text.lower():
                sections.append(text)
    check(len(sections) == 1, "ambiguous or missing indications section")
    return dict(
        setId=uid,
        version=version,
        effective=effective,
        published=iso(label["publishedDate"]),
        assetId=ALIASES[key(label["asset"])],
        text=sections[0],
        source=label["sourceUrl"],
    )


def primary_results(raw):
    measures = raw["resultsSection"]["outcomeMeasuresModule"]["outcomeMeasures"]
    output = []
    for m in measures:
        if m["type"] != "PRIMARY":
            continue
        check(m.get("reportingStatus", "POSTED") == "POSTED", "unposted primary measure")
        groups = {g["id"]: g["title"] for g in m["groups"]}
        check(groups and len(groups) == len(m["groups"]), "duplicate group")
        values = []
        for cls in m["classes"]:
            for category in cls["categories"]:
                denoms = category.get("denoms") or cls.get("denoms") or m.get("denoms", [])
                counts = [c for d in denoms if d["units"].lower() == "participants" for c in d["counts"]]
                size = {c["groupId"]: c["value"] for c in counts}
                check(len(size) == len(counts), "ambiguous participant count")
                for measurement in category["measurements"]:
                    gid = measurement["groupId"]
                    check(gid in groups and measurement.get("value") not in ("", None), "missing group/value")
                    check(gid in size and str(size[gid]).isdigit(), "no matching denominator")
                    values.append(
                        dict(
                            group=groups[gid],
                            groupId=gid,
                            n=size[gid],
                            category=" · ".join(filter(None, [cls.get("title"), category.get("title")])),
                            value=measurement["value"],
                            lower=measurement.get("lowerLimit"),
                            upper=measurement.get("upperLimit"),
                            spread=measurement.get("spread"),
                        )
                    )
        check(values and m["title"] and m["unitOfMeasure"] and m["timeFrame"], "missing outcome details")
        analyses = m.get("analyses", [])
        check(all(set(a.get("groupIds", [])) <= groups.keys() for a in analyses), "unknown comparison group")
        output.append(
            dict(
                endpoint=m["title"],
                definition=m.get("description"),
                population=m.get("populationDescription"),
                timeFrame=m["timeFrame"],
                units=m["unitOfMeasure"],
                parameter=m.get("paramType"),
                dispersion=m.get("dispersionType"),
                values=values,
                analyses=analyses,
            )
        )
    check(output, "no posted primary outcomes")
    return output


# Only explicit prior-line requirements in inclusion criteria qualify. Avoid converting
# a count of drugs, prior regimens, cycles or transplants to a line of therapy.
PRIOR = re.compile(
    r"^(?:participants? (?:with multiple myeloma who )?)?(?:has |have |had )?(?:received )?"
    r"(?:(at least )?([1-4]|one|two|three|four)(?: (?:to|through) ([2-4])|[-–]([2-4]))?)"
    r" prior lines? of (?:anti-?myeloma )?therapy\b",
    re.I,
)


def eligibility(criteria):
    if "inclusion" not in criteria.lower() or "exclusion" not in criteria.lower():
        return None
    inclusion = re.split("exclusion", criteria, flags=re.I)[0]
    lines = [s.strip("* •-") for s in inclusion.splitlines() if re.search("prior lines?", s, re.I)]
    if len(lines) != 1:
        return None
    match = PRIOR.match(lines[0])
    if not match or re.search(
        r"\b(?:or|except|unless|cohort|maximum|no more|up to)\b",
        lines[0][match.end() :].split(".")[0].split(", which must include")[0],
        re.I,
    ):
        return None
    least, low, high, end = match.groups()
    start = int(low) if low.isdigit() else ["", "one", "two", "three", "four"].index(low.lower())
    stop = int(high or end) if high or end else None
    if (least and stop) or (not least and not stop) or (stop and stop < start):
        return None
    return dict(minPrior=start, maxPrior=stop, population=lines[0].split(". Note:")[0])


def parse_study(raw, trial):
    p = raw["protocolSection"]
    ident, status = p["identificationModule"], p["statusModule"]
    nct = trial["nctId"]
    check(ident["nctId"] == nct and NCT.fullmatch(nct), "registry identity mismatch")
    revision = iso(status["lastUpdatePostDateStruct"]["date"])
    check(
        revision == trial["lastUpdated"] and status["overallStatus"] == trial["status"],
        "registry version drift",
    )
    design = p["designModule"]["designInfo"]
    arms = p["armsInterventionsModule"]["armGroups"]
    interventions = p["armsInterventionsModule"]["interventions"]
    ids = sorted({i for drug in interventions for i in matches(drug["name"])})
    criteria = p["eligibilityModule"]["eligibilityCriteria"]
    check(criteria and arms and ids, "missing criteria, study arms or known therapies")
    has_results = trial["hasResults"]
    check(bool(raw.get("hasResults")) == has_results, "results flag changed")
    first = iso(status["resultsFirstPostDateStruct"]["date"]) if has_results else None
    return dict(
        nct=nct,
        date=revision,
        name=ident["briefTitle"],
        design=design,
        assetIds=ids,
        source=trial["sourceUrl"],
        eligibility=eligibility(criteria),
        criteria=criteria,
        arms=[dict(name=a["label"], role=a.get("type"), drugs=a.get("interventionNames", [])) for a in arms],
        resultsDate=first,
        outcomes=primary_results(raw) if has_results else [],
    )


def parse_publications(data, requested):
    root = ET.fromstring(data)
    result = {}
    for article in root.findall("PubmedArticle"):
        pmid = article.findtext("MedlineCitation/PMID")
        check(pmid in requested and pmid not in result, "unexpected PMID")
        types = [t.text for t in article.findall(".//PublicationType")]
        check(types, "publication type missing")
        ids = set(
            NCT.findall(
                " ".join(
                    "".join(t.itertext()).upper()
                    for t in article.findall(".//AbstractText") + article.findall(".//AccessionNumber")
                )
            )
        )
        row = dict(types=types, ncts=sorted(ids))
        published = article.find(".//ArticleDate[@DateType='Electronic']")
        if published is not None:
            row["published"] = date(
                *(int(published.findtext(k)) for k in ("Year", "Month", "Day"))
            ).isoformat()
        result[pmid] = row
    check(set(result) == set(requested), "incomplete PubMed metadata")
    return result

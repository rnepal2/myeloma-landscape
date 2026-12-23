#!/usr/bin/env python3
"""Build a compact, validated multiple-myeloma landscape snapshot.

Uses only the Python standard library so the scheduled workflow stays portable.
"""
from __future__ import annotations

import hashlib
from calendar import monthrange
from html.parser import HTMLParser
import json
import os
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

if __package__:
    from . import intelligence, clinical_sources
else:
    import intelligence, clinical_sources

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data"
PREVIOUS = OUT / "trials.json"
PREVIOUS_CHANGES = OUT / "changes.json"
ONTOLOGY = json.loads((ROOT / "config" / "ontology.json").read_text())
REGULATORY = json.loads((ROOT / "config" / "regulatory_events.json").read_text())
API = "https://clinicaltrials.gov/api/v2/studies"
FDA_ONCOLOGY = "https://www.fda.gov/drugs/resources-information-approved-drugs/oncology-cancerhematologic-malignancies-approval-notifications"
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
EUTILS_TOOL = "myeloma_landscape"
NIH_REPORTER = "https://api.reporter.nih.gov/v2/projects/search"
DAILYMED_SPLS = "https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json"
EMA_MEDICINES = "https://www.ema.europa.eu/en/documents/report/medicines-output-medicines_json-report_en.json"
FDA_SHORTAGES = "https://api.fda.gov/drug/shortages.json"
LABEL_DRUGS = ["anitocabtagene autoleucel", "linvoseltamab", "iberdomide", "daratumumab", "isatuximab", "teclistamab", "belantamab mafodotin", "ciltacabtagene autoleucel", "idecabtagene vicleucel", "elranatamab", "talquetamab", "bortezomib", "carfilzomib", "lenalidomide", "pomalidomide", "selinexor", "ixazomib", "elotuzumab", "melphalan"]
PUBMED_TARGET_TERMS = {
    "BCMA": ["BCMA", '"B-cell maturation antigen"', "TNFRSF17", "teclistamab", "elranatamab", "belantamab", "idecabtagene", "ciltacabtagene"],
    "CD38": ["CD38", "daratumumab", "isatuximab"],
    "Cereblon": ["cereblon", "CRBN", "lenalidomide", "pomalidomide", "thalidomide", "mezigdomide", "iberdomide"],
    "Proteasome": ["proteasome", "bortezomib", "carfilzomib", "ixazomib"],
    "Glucocorticoid receptor": ['"glucocorticoid receptor"', "NR3C1", "dexamethasone"],
    "DNA alkylation": ["alkylating", "melphalan", "cyclophosphamide"],
    "GPRC5D": ["GPRC5D", "talquetamab"],
    "SLAMF7": ["SLAMF7", "elotuzumab"],
    "BCL-2": ['"BCL-2"', "BCL2", "venetoclax"],
    "XPO1": ["XPO1", '"exportin 1"', "selinexor"],
    "FcRH5": ["FcRH5", "FCRL5", "cevostamab"],
}
QUERY = '"Multiple Myeloma"'
FIELDS = "|".join([
    "NCTId", "BriefTitle", "BriefSummary", "OverallStatus", "Phase", "StudyType",
    "LeadSponsorName", "LeadSponsorClass", "CollaboratorName", "InterventionName", "InterventionType",
    "Condition", "StartDate", "PrimaryCompletionDate", "CompletionDate", "EnrollmentCount",
    "LocationCity", "LocationState", "LocationCountry", "HasResults", "StudyFirstPostDate",
    "LastUpdatePostDate", "ResultsFirstPostDate",
])
ACTIVE = {"RECRUITING", "ACTIVE_NOT_RECRUITING", "NOT_YET_RECRUITING", "ENROLLING_BY_INVITATION"}
PHASE_ORDER = {"EARLY_PHASE1": 0.5, "PHASE1": 1, "PHASE2": 2, "PHASE3": 3, "PHASE4": 4, "NA": 0}


def add_months(value: date, months: int) -> date:
    """Shift a date by calendar months, clamping to the target month end."""
    year, month_index = divmod(value.year * 12 + value.month - 1 + months, 12)
    month = month_index + 1
    return value.replace(
        year=year,
        month=month,
        day=min(value.day, monthrange(year, month)[1]),
    )


def fiscal_year(value: date) -> int:
    return value.year + (value.month >= 10)


def date_bounds(value: str) -> tuple[date, date]:
    """Preserve uncertainty in year-only and month-only registry dates."""
    parts = [int(part) for part in value.split("-")]
    year = parts[0]
    month = parts[1] if len(parts) > 1 else 1
    first = date(year, month, parts[2] if len(parts) > 2 else 1)
    last = first if len(parts) == 3 else date(year, month, monthrange(year, month)[1]) if len(parts) == 2 else date(year, 12, 31)
    return first, last


def date_in_window(value: str | None, start: date, end: date) -> bool:
    if not value:
        return False
    first, last = date_bounds(value)
    return first <= end and last >= start


def ncbi_contact() -> str:
    contact = os.environ.get("NCBI_EMAIL", "").strip()
    if not contact:
        raise RuntimeError("NCBI_EMAIL is required for PubMed E-utilities requests")
    return contact


def eutils_url(endpoint: str, params: dict[str, str]) -> str:
    query = urllib.parse.urlencode({**params, "tool": EUTILS_TOOL, "email": ncbi_contact()})
    return f"{EUTILS}/{endpoint}?{query}"


def fetch_json(url: str, attempts: int = 4) -> dict:
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "myeloma-landscape-radar/0.1 (public research project)"})
            with urllib.request.urlopen(req, timeout=45) as response:
                payload = json.load(response)
            if isinstance(payload, dict) and (payload.get("error") or payload.get("ERROR") or payload.get("esearchresult", {}).get("ERROR")):
                raise RuntimeError("Upstream API returned an error payload")
            return payload
        except Exception as exc:
            wait = getattr(exc, "headers", {}).get("Retry-After", "")
            delay = max(2 ** attempt, int(wait) if wait.isdigit() else 0)
            if attempt == attempts - 1 or delay > 90:
                raise
            time.sleep(delay)
    raise RuntimeError("unreachable")


def post_json(url: str, payload: dict, attempts: int = 4) -> dict:
    body = json.dumps(payload).encode("utf-8")
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": "myeloma-landscape-radar/0.1 (public research project)", "Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.load(response)
        except Exception as exc:
            wait = getattr(exc, "headers", {}).get("Retry-After", "")
            delay = max(2 ** attempt, int(wait) if wait.isdigit() else 0)
            if attempt == attempts - 1 or delay > 90:
                raise
            time.sleep(delay)
    raise RuntimeError("unreachable")


def fetch_studies() -> list[dict]:
    studies, token = [], None
    while True:
        params = {"query.cond": QUERY, "pageSize": "1000", "format": "json", "fields": FIELDS}
        if token:
            params["pageToken"] = token
        payload = fetch_json(f"{API}?{urllib.parse.urlencode(params)}")
        studies.extend(payload["studies"])
        if token and payload.get("nextPageToken") == token:
            raise RuntimeError("ClinicalTrials.gov repeated page token")
        if payload.get("nextPageToken"):
            time.sleep(0.6)
        token = payload.get("nextPageToken")
        print(f"Fetched {len(studies):,} studies", file=sys.stderr)
        if not token:
            return studies


class FdaTableParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_row = False; self.in_cell = False; self.cell_parts = []; self.cells = []; self.href = None; self.rows = []; self.full_rows = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "tr":
            self.in_row = True; self.cells = []; self.href = None
        elif self.in_row and tag == "td":
            self.in_cell = True; self.cell_parts = []
        elif self.in_cell and tag == "a" and not self.href:
            self.href = attrs.get("href")

    def handle_data(self, data):
        if self.in_cell:
            self.cell_parts.append(data)

    def handle_endtag(self, tag):
        if tag == "td" and self.in_cell:
            self.cells.append(re.sub(r"\s+", " ", "".join(self.cell_parts)).strip())
            self.in_cell = False
        elif tag == "tr" and self.in_row:
            if len(self.cells) >= 3:
                self.full_rows.append(self.cells)
                self.rows.append((self.cells[0], self.cells[1], self.cells[2], self.href))
            self.in_row = False


def fetch_fda_events() -> list[dict]:
    html = clinical_sources.read_bytes(FDA_ONCOLOGY).decode("utf8")
    parser = FdaTableParser(); parser.feed(html)
    events = []
    for title, detail, raw_date, href in parser.rows:
        if "multiple myeloma" not in f"{title} {detail}".lower():
            continue
        try:
            date = datetime.strptime(raw_date.strip(), "%m/%d/%Y").date().isoformat()
        except ValueError:
            continue
        matched_assets = [asset for asset in ONTOLOGY["assets"] if any(re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", title, re.I) for alias in asset["aliases"])]
        direct_url = urllib.parse.urljoin("https://www.fda.gov", href or FDA_ONCOLOGY)
        events.append({
            "id": slug(f"fda-{date}-{title}"), "date": date,
            "asset": " + ".join(asset["name"] for asset in matched_assets) or "See FDA source",
            "title": title, "detail": detail, "target": " / ".join(sorted({asset["target"] for asset in matched_assets})) or "See FDA source",
            "eventType": "Accelerated approval" if "accelerated approval" in title.lower() else "Approval" if "approv" in title.lower() else "FDA notice",
            "sourceUrl": direct_url,
        })
    if not events:
        raise RuntimeError("FDA page returned no multiple myeloma approval events")
    return sorted(events, key=lambda x: x["date"], reverse=True)


def fetch_pubmed_evidence() -> dict:
    query = '("multiple myeloma"[Title] OR "plasma cell myeloma"[Title])'
    params = {"db": "pubmed", "term": query, "retmode": "json", "retmax": "200", "sort": "pub date"}
    search = fetch_json(eutils_url("esearch.fcgi", params))
    search_result = search.get("esearchresult", {})
    ids = search_result.get("idlist", [])
    if not ids:
        raise RuntimeError("PubMed returned no evidence records")
    time.sleep(0.4)
    summaries = fetch_json(eutils_url("esummary.fcgi", {"db": "pubmed", "id": ",".join(ids), "retmode": "json"})).get("result", {})
    publications = []
    for pmid in ids:
        item = summaries.get(pmid, {})
        title = re.sub(r"\s+", " ", item.get("title", "")).strip().rstrip(".")
        if not title:
            continue
        lower = title.lower()
        linked_assets = []
        linked_targets = set()
        for asset in ONTOLOGY["assets"]:
            if any(re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", lower) for alias in asset["aliases"]):
                linked_assets.append(asset["name"]); linked_targets.add(asset["target"])
        for rule in ONTOLOGY["target_rules"]:
            if re.search(rule["pattern"], lower, re.I):
                linked_targets.add(rule["value"])
        article_ids = {x.get("idtype"): x.get("value") for x in item.get("articleids", [])}
        date = item.get("sortpubdate", "")[:10].replace("/", "-") or item.get("pubdate", "")
        authors = [x.get("name") for x in item.get("authors", [])[:4] if x.get("name")]
        publications.append({
            "pmid": pmid, "title": title, "date": date, "journal": item.get("fulljournalname") or item.get("source") or "Not reported",
            "authors": authors, "doi": article_ids.get("doi"), "linkedAssets": sorted(set(linked_assets)),
            "linkedTargets": sorted(linked_targets), "sourceUrl": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
        })
    # One batched metadata request. Do not infer a trial report from drug names.
    time.sleep(0.4)
    meta = clinical_sources.parse_publications(clinical_sources.read_bytes(eutils_url("efetch.fcgi", {
        "db": "pubmed", "id": ",".join(ids), "retmode": "xml"
    })), ids)
    for publication in publications:
        publication.update(meta[publication["pmid"]])
    counts_by_year = []
    current_year = datetime.now(timezone.utc).year
    for year in range(current_year - 5, current_year + 1):
        time.sleep(0.4)
        year_query = f'{query} AND {year}[PDAT]'
        count_payload = fetch_json(eutils_url("esearch.fcgi", {"db": "pubmed", "term": year_query, "retmode": "json", "retmax": "0"}))
        counts_by_year.append({"name": str(year), "value": int(count_payload.get("esearchresult", {}).get("count", 0))})
    journal_counter = Counter(pub["journal"] for pub in publications)
    window_start = current_year - 2
    disease_scope = '("multiple myeloma"[Title/Abstract] OR "plasma cell myeloma"[Title/Abstract])'
    target_counts = []
    for target, terms in PUBMED_TARGET_TERMS.items():
        target_scope = " OR ".join(f"{term}[Title/Abstract]" for term in terms)
        target_query = f"{disease_scope} AND ({target_scope}) AND {window_start}:{current_year}[PDAT]"
        time.sleep(0.34)
        target_payload = fetch_json(eutils_url("esearch.fcgi", {"db": "pubmed", "term": target_query, "retmode": "json", "retmax": "0"}))
        target_counts.append({"name": target, "value": int(target_payload.get("esearchresult", {}).get("count", 0))})
    target_counts.sort(key=lambda item: (-item["value"], item["name"]))
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "query": query, "totalCount": int(search_result.get("count", 0)), "sampleSize": len(publications),
        "countsByYear": counts_by_year, "targetMomentum": target_counts, "targetCountWindow": f"{window_start}–{current_year}",
        "topJournals": [{"name": k, "value": v} for k, v in journal_counter.most_common(8)],
        "publications": publications,
        "methodology": f"The literature explorer searches the 200 retrieved PubMed citations with multiple myeloma or plasma cell myeloma in the title. Target queries use reviewed title/abstract terms during {window_start}–{current_year} and can overlap. NIH records require multiple myeloma in the project title; the displayed fiscal-year range applies to the retrieved funding snapshot."
    }


def fetch_nih_grants() -> dict:
    current_fy = fiscal_year(datetime.now(timezone.utc).date())
    grant_payload = {
        "criteria": {"advanced_text_search": {"operator": "and", "search_field": "projecttitle", "search_text": '"multiple myeloma"'}, "fiscal_years": [current_fy - 2, current_fy - 1, current_fy]},
        "include_fields": ["ApplId", "ProjectTitle", "Organization", "ProjectNum", "FiscalYear", "AwardAmount", "AwardNoticeDate", "ProjectStartDate", "ProjectEndDate", "PrincipalInvestigators", "ProjectDetailUrl"],
        "offset": 0, "limit": 250, "sort_field": "award_notice_date", "sort_order": "desc"
    }
    grant_response = post_json(NIH_REPORTER, grant_payload)
    grant_items = list(grant_response.get("results", []))
    total_grants = int(grant_response.get("meta", {}).get("total", len(grant_items)))
    while len(grant_items) < total_grants:
        grant_payload["offset"] = len(grant_items)
        time.sleep(1.1)
        page = post_json(NIH_REPORTER, grant_payload).get("results", [])
        if not page:
            raise RuntimeError("NIH RePORTER pagination ended before all records were retrieved")
        grant_items.extend(page)
    grants = []
    for item in grant_items:
        org = item.get("organization") or {}
        grants.append({
            "id": str(item.get("appl_id")), "title": item.get("project_title", "Untitled project"),
            "organization": org.get("org_name", "Not reported"), "projectNumber": item.get("project_num"),
            "fiscalYear": item.get("fiscal_year"), "awardAmount": item.get("award_amount") or 0,
            "awardDate": (item.get("award_notice_date") or "")[:10],
            "principalInvestigators": [x.get("full_name", "").strip() for x in item.get("principal_investigators", []) if x.get("full_name")],
            "sourceUrl": item.get("project_detail_url") or "https://reporter.nih.gov/",
        })
    grant_years = Counter()
    for grant in grants:
        grant_years[str(grant["fiscalYear"])] += grant["awardAmount"]
    return {
        "grantsGeneratedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "grantCount": total_grants, "grants": grants, "currentFiscalYear": current_fy,
        "grantAwardsByYear": [{"name": str(y), "value": grant_years[str(y)]} for y in range(current_fy - 2, current_fy + 1)],
    }


def parse_human_date(value: str) -> str:
    for pattern in ("%b %d, %Y", "%d/%m/%Y", "%m/%d/%Y"):
        try:
            return datetime.strptime(value, pattern).date().isoformat()
        except (TypeError, ValueError):
            pass
    return value or ""


def fetch_market_context() -> dict:
    labels, seen_setids = [], set()
    for drug in LABEL_DRUGS:
        payload = fetch_json(f"{DAILYMED_SPLS}?{urllib.parse.urlencode({'drug_name':drug,'pagesize':'5'})}")
        for item in payload["data"]:
            setid = item.get("setid")
            if not setid or setid in seen_setids:
                continue
            seen_setids.add(setid)
            labels.append({
                "asset": classify_intervention(drug, "DRUG")["canonicalName"], "title": item.get("title", drug),
                "publishedDate": parse_human_date(item.get("published_date", "")), "version": item.get("spl_version"),
                "setId": setid, "sourceUrl": f"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid={setid}"
            })
        time.sleep(0.15)
    labels.sort(key=lambda x: x["publishedDate"], reverse=True)

    ema_payload = fetch_json(EMA_MEDICINES)
    ema_records = []
    for item in ema_payload.get("data", []):
        indication = item.get("therapeutic_indication") or ""
        area = item.get("therapeutic_area_mesh") or ""
        if "multiple myeloma" not in indication.lower() and "plasma cell myeloma" not in area.lower():
            continue
        ema_records.append({
            "name": item.get("name_of_medicine"), "activeSubstance": item.get("international_non_proprietary_name_common_name") or item.get("active_substance"),
            "status": item.get("medicine_status"), "lastUpdated": parse_human_date(item.get("last_updated_date", "")),
            "holder": item.get("marketing_authorisation_developer_applicant_holder"), "orphan": item.get("orphan_medicine") == "Yes",
            "conditional": item.get("conditional_approval") == "Yes", "advancedTherapy": item.get("advanced_therapy") == "Yes",
            "sourceUrl": item.get("medicine_url"),
        })
    ema_records.sort(key=lambda x: x["lastUpdated"], reverse=True)

    shortage_query = 'status:"Current" AND therapeutic_category:"Oncology"'
    shortage_payload = fetch_json(f"{FDA_SHORTAGES}?{urllib.parse.urlencode({'search':shortage_query,'limit':'100'})}")
    alias_terms = sorted({alias for asset in ONTOLOGY["assets"] for alias in asset["aliases"] if len(alias) >= 5}, key=len, reverse=True)
    shortages = []
    for item in shortage_payload.get("results", []):
        generic = item.get("generic_name", "")
        lower = generic.lower()
        match = next((alias for alias in alias_terms if alias in lower), None)
        if not match:
            continue
        classified = classify_intervention(match, "DRUG")
        shortages.append({
            "asset": classified["canonicalName"], "genericName": generic, "availability": item.get("availability", "Not reported"),
            "company": item.get("company_name", "Not reported"), "dosageForm": item.get("dosage_form"),
            "updatedDate": parse_human_date(item.get("update_date", "")), "reason": item.get("shortage_reason"),
            "presentation": item.get("presentation"), "sourceUrl": "https://dps.fda.gov/drugshortages"
        })
    shortages.sort(key=lambda x: x["updatedDate"], reverse=True)
    shortages.sort(key=lambda x: 0 if "unavailable" in x["availability"].lower() else 1 if "limited" in x["availability"].lower() else 2)
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "dailyMedLabels": labels, "emaMedicines": ema_records, "shortages": shortages,
        "emaSourceUpdatedAt": ema_payload.get("meta", {}).get("timestamp"),
        "shortageSourceUpdatedAt": shortage_payload.get("meta", {}).get("last_updated"),
        "methodology": "DailyMed labels are matched through a reviewed therapy list. EMA records require multiple myeloma in the therapeutic indication or plasma cell myeloma in the therapeutic area. FDA shortage records are limited to current oncology records matching reviewed therapy aliases; availability is presentation-specific."
    }


def target_family(value: str | None) -> str | None:
    if not value or value == "Unclassified":
        return None
    for family in ("BCMA", "GPRC5D", "FcRH5", "CD38", "Cereblon", "Proteasome", "XPO1", "BCL-2", "SLAMF7"):
        if value.startswith(family):
            return family
    return value


def build_strategic_intelligence(trials: list[dict], assets: list[dict], summary: dict, evidence: dict, now: str) -> dict:
    active = [t for t in trials if t["studyType"] == "INTERVENTIONAL" and t["status"] in ACTIVE]
    target_trials, target_recruiting, target_phase3 = defaultdict(set), defaultdict(set), defaultdict(set)
    target_sponsors, country_trials = defaultdict(set), defaultdict(set)
    modality_trials, modality_assets, modality_sponsors = defaultdict(set), defaultdict(set), defaultdict(set)
    for trial in active:
        families, modalities = set(), set()
        for intervention in trial["interventions"]:
            family = target_family(intervention.get("target"))
            if family: families.add(family)
            modality = intervention.get("modality")
            if modality and modality not in {"Drug", "Biological", "Unclassified"}: modalities.add(modality)
        for family in families:
            target_trials[family].add(trial["nctId"]); target_sponsors[family].add(trial["sponsor"])
            if trial["status"] == "RECRUITING": target_recruiting[family].add(trial["nctId"])
            if "PHASE3" in trial["phases"]: target_phase3[family].add(trial["nctId"])
        for modality in modalities:
            modality_trials[modality].add(trial["nctId"]); modality_sponsors[modality].add(trial["sponsor"])
        for country in trial["countries"]:
            country_trials[country].add(trial["nctId"])
    target_assets = defaultdict(set)
    for asset in assets:
        if asset["activeTrialCount"] <= 0: continue
        family = target_family(asset.get("target"))
        if family: target_assets[family].add(asset["id"])
        modality = asset.get("modality")
        if modality and modality not in {"Drug", "Biological", "Unclassified"}: modality_assets[modality].add(asset["id"])
    evidence_targets = Counter({target_family(item["name"]): item["value"] for item in evidence["targetMomentum"]})
    evidence_targets.pop(None, None)
    grant_targets = Counter()
    for grant in evidence["grants"]:
        lower = grant["title"].lower(); matched = set()
        for asset in ONTOLOGY["assets"]:
            if any(alias in lower for alias in asset["aliases"]): matched.add(target_family(asset["target"]))
        for rule in ONTOLOGY["target_rules"]:
            if re.search(rule["pattern"], lower, re.I): matched.add(target_family(rule["value"]))
        grant_targets.update(x for x in matched if x)
    target_rows = []
    all_targets = set(target_trials) | set(target_assets) | set(evidence_targets) | set(grant_targets)
    for target in all_targets:
        trials_n, assets_n, sponsors_n = len(target_trials[target]), len(target_assets[target]), len(target_sponsors[target])
        target_rows.append({"target":target, "activeTrials":trials_n, "recruitingTrials":len(target_recruiting[target]), "phase3Trials":len(target_phase3[target]), "activeAssets":assets_n, "sponsors":sponsors_n, "recentPublications":evidence_targets[target] if target in evidence_targets else None, "recentGrants":grant_targets[target]})
    target_rows.sort(key=lambda x: (-x["activeTrials"], x["target"]))
    modality_rows = [{"modality":m, "activeTrials":len(modality_trials[m]), "activeAssets":len(modality_assets[m]), "sponsors":len(modality_sponsors[m])} for m in set(modality_trials) | set(modality_assets)]
    modality_rows.sort(key=lambda x: (-x["activeTrials"], x["modality"]))
    sponsor_counts = Counter(t["sponsor"] for t in active)
    sponsor_classes = {t["sponsor"]: t.get("sponsorClass", "OTHER") for t in active}
    sponsor_rows = [{"name":k,"sponsorClass":sponsor_classes.get(k,"OTHER"),"activeTrials":v,"share":round(100*v/len(active),1)} for k,v in sponsor_counts.most_common()]
    top_sponsors = sponsor_rows[:20]
    industry_sponsors = [x for x in sponsor_rows if x["sponsorClass"] == "INDUSTRY"][:10]
    institution_sponsors = [x for x in sponsor_rows if x["sponsorClass"] != "INDUSTRY"][:10]
    top5_share = round(100 * sum(v for _,v in sponsor_counts.most_common(5)) / max(1,len(active)), 1)
    country_rows = [{"country":k,"activeTrials":len(v)} for k,v in country_trials.items()]
    country_rows.sort(key=lambda x:(-x["activeTrials"],x["country"]))
    today = datetime.fromisoformat(now.replace("Z", "+00:00")).date()
    cutoff = add_months(today, 18)
    late_stage = sorted([{"nctId": t["nctId"], "title": t["title"], "date": t["primaryCompletionDate"], "phase": "PHASE3", "sponsor": t["sponsor"]} for t in active if "PHASE3" in t["phases"] and date_in_window(t.get("primaryCompletionDate"), today, cutoff)], key=lambda x: x["date"])
    crowded = target_rows[0]
    literature = max(target_rows, key=lambda x: (x["recentPublications"] or 0, x["target"]))
    current_fy = evidence.get("currentFiscalYear") or max((int(row["name"]) for row in evidence.get("grantAwardsByYear", [])), default=fiscal_year(today))
    current_grants = [grant for grant in evidence["grants"] if grant["fiscalYear"] == current_fy]
    current_funding = sum(grant["awardAmount"] for grant in current_grants)
    funding_metric = f"${current_funding / 1_000_000:.1f}M" if current_funding >= 1_000_000 else f"${current_funding / 1_000:.0f}K"
    signals = [
        {"id":"target-activity","theme":"Registered target activity","metric":f"{crowded['activeTrials']} active trials","title":f"{crowded['target']} has the largest target-linked active-trial set","detail":f"The set contains {crowded['activeAssets']} classified active assets and {crowded['sponsors']} distinct lead sponsors in ClinicalTrials.gov.","tone":"amber"},
        {"id":"publication-activity","theme":"Scientific literature","metric":f"{literature['recentPublications']:,} PubMed records" if literature["recentPublications"] is not None else "Not queried","title":f"{literature['target']} has the highest target-linked literature count" if literature["recentPublications"] is not None else "Target-linked query counts are unavailable","detail":f"Count from reviewed title/abstract terms within the {evidence['targetCountWindow']} PubMed window; target query results can overlap.","tone":"teal"},
        {"id":"nih-funding","theme":"Public funding","metric":f"{funding_metric} in FY{current_fy}","title":f"NIH RePORTER returned {len(current_grants)} FY{current_fy} records","detail":"Award amounts are summed from retrieved disease-title project records for the stated fiscal year; source status shows when those records were last retrieved.","tone":"purple"},
        {"id":"sponsor-concentration","theme":"Sponsor distribution","metric":f"{top5_share}% top-five share","title":"Share of active trials attributed to the five largest lead sponsors","detail":f"The denominator is {len(active)} active interventional studies across {len(sponsor_counts)} distinct registered lead sponsors.","tone":"blue"},
        {"id":"catalyst-window","theme":"Completion dates","metric":f"{len(late_stage)} Phase 3 dates","title":"Registered primary-completion dates within the next 18 months","detail":"Dates are sponsor-submitted estimates from ClinicalTrials.gov and can be revised.","tone":"purple"},
        {"id":"global-footprint","theme":"Geographic coverage","metric":f"{len(country_rows)} countries","title":"Countries with a registered site in at least one active study","detail":f"The United States appears on {len(country_trials['United States'])} active studies; counts depend on registry location completeness.","tone":"blue"}
    ]
    return {"generatedAt":now,"targetLandscape":target_rows,"modalityLandscape":modality_rows,"topSponsors":top_sponsors,"industrySponsors":industry_sponsors,"institutionSponsors":institution_sponsors,"top5SponsorShare":top5_share,"geographicFootprint":country_rows,"lateStageMilestones":late_stage,"landscapeMeasures":signals,"methodology":"Target rows count distinct active interventional studies and linked intervention entities, registered lead sponsors, target-linked PubMed query counts, and title-matched NIH project records. A study can appear under several targets. Source counts are not measures of clinical or commercial value."}


def compact_date(module: dict, key: str) -> str | None:
    return (module.get(key) or {}).get("date")


def clean_name(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[®™]", "", value)).strip()


def slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def classify_intervention(name: str, kind: str) -> dict:
    cleaned, lower = clean_name(name), clean_name(name).lower()
    for asset in ONTOLOGY["assets"]:
        if any(re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", lower) for alias in asset["aliases"]):
            return {"name": cleaned, "canonicalName": asset["name"], "type": kind, "target": asset["target"], "modality": asset["modality"]}
    target = next((r["value"] for r in ONTOLOGY["target_rules"] if re.search(r["pattern"], lower, re.I)), None)
    modality = next((r["value"] for r in ONTOLOGY["modality_rules"] if re.search(r["pattern"], lower, re.I)), None)
    if not modality:
        modality = {"DRUG": "Drug", "BIOLOGICAL": "Biological", "COMBINATION_PRODUCT": "Combination product"}.get(kind)
    result = {"name": cleaned, "canonicalName": cleaned, "type": kind}
    if target:
        result["target"] = target
    if modality:
        result["modality"] = modality
    return result


def infer_setting(title: str, summary: str) -> str:
    text = f"{title} {summary}".lower()
    if "smoldering" in text or "smouldering" in text:
        return "Smoldering"
    if "newly diagnosed" in text or "new diagnosis" in text or "frontline" in text or "front-line" in text:
        if "transplant ineligible" in text or "not eligible for transplant" in text:
            return "Newly diagnosed · transplant ineligible"
        if "transplant eligible" in text:
            return "Newly diagnosed · transplant eligible"
        return "Newly diagnosed"
    if "relapsed" in text or "refractory" in text or "rrmm" in text:
        return "Relapsed / refractory"
    if "maintenance" in text:
        return "Maintenance"
    if "plasma cell leukemia" in text:
        return "Plasma cell leukemia"
    return "Multiple myeloma · setting not classified"


def normalize(raw: dict) -> dict:
    p = raw.get("protocolSection", {})
    ident, status = p.get("identificationModule", {}), p.get("statusModule", {})
    sponsor = p.get("sponsorCollaboratorsModule", {})
    design, arms = p.get("designModule", {}), p.get("armsInterventionsModule", {})
    contacts, conditions = p.get("contactsLocationsModule", {}), p.get("conditionsModule", {})
    desc = p.get("descriptionModule", {})
    title, brief = ident.get("briefTitle", "Untitled study"), desc.get("briefSummary", "")
    interventions = [classify_intervention(x.get("name", "Unknown intervention"), x.get("type", "OTHER")) for x in arms.get("interventions", [])]
    locations = []
    seen_locations = set()
    for loc in contacts.get("locations", []):
        item = {k: v for k, v in {"city": loc.get("city"), "state": loc.get("state"), "country": loc.get("country")}.items() if v}
        marker = tuple(item.items())
        if marker and marker not in seen_locations:
            locations.append(item); seen_locations.add(marker)
    nct_id = ident.get("nctId")
    lead = clean_name((sponsor.get("leadSponsor") or {}).get("name") or "Not reported")
    return {
        "nctId": nct_id, "title": title, "status": status.get("overallStatus", "UNKNOWN"),
        "phases": design.get("phases", ["NA"]), "sponsor": lead,
        "sponsorClass": (sponsor.get("leadSponsor") or {}).get("class", "OTHER"),
        "collaborators": [x.get("name") for x in sponsor.get("collaborators", []) if x.get("name")],
        "interventions": interventions, "conditions": conditions.get("conditions", []),
        "startDate": compact_date(status, "startDateStruct"),
        "primaryCompletionDate": compact_date(status, "primaryCompletionDateStruct"),
        "completionDate": compact_date(status, "completionDateStruct"),
        "enrollment": (design.get("enrollmentInfo") or {}).get("count"), "studyType": design.get("studyType", "UNKNOWN"),
        "resultsFirstPosted": compact_date(status, "resultsFirstPostDateStruct"),
        "hasResults": raw.get("hasResults"), "locations": locations[:12], "countries": sorted({location["country"] for location in locations if location.get("country")}), "briefSummary": brief[:800],
        "firstPosted": compact_date(status, "studyFirstPostDateStruct"), "lastUpdated": compact_date(status, "lastUpdatePostDateStruct"),
        "setting": infer_setting(title, brief), "sourceUrl": f"https://clinicaltrials.gov/study/{nct_id}"
    }


def make_assets(trials: list[dict]) -> list[dict]:
    groups = {}
    ignored = {"PLACEBO", "NO INTERVENTION", "STANDARD OF CARE"}
    for trial in trials:
        seen_entities = set()
        for intervention in trial["interventions"]:
            if intervention["type"] not in {"DRUG", "BIOLOGICAL", "COMBINATION_PRODUCT"} or intervention["canonicalName"].upper() in ignored:
                continue
            key = slug(intervention["canonicalName"])
            group = groups.setdefault(key, {"id": key, "name": intervention["canonicalName"], "aliases": set(), "target": intervention.get("target", "Unclassified"), "modality": intervention.get("modality", "Unclassified"), "trials": [], "sponsors": set(), "settings": set(), "statuses": Counter(), "phases": set(), "active": 0, "recruiting": 0})
            group["aliases"].add(intervention["name"])
            if key in seen_entities:
                continue
            seen_entities.add(key)
            group["trials"].append(trial["nctId"]); group["sponsors"].add(trial["sponsor"]); group["settings"].add(trial["setting"]); group["statuses"][trial["status"]] += 1; group["phases"].update(trial["phases"])
            if trial["studyType"] == "INTERVENTIONAL" and trial["status"] in ACTIVE:
                group["active"] += 1
            if trial["studyType"] == "INTERVENTIONAL" and trial["status"] == "RECRUITING":
                group["recruiting"] += 1
    result = []
    for g in groups.values():
        unique_trials = sorted(set(g["trials"]))
        statuses = g["statuses"]
        result.append({"id": g["id"], "name": g["name"], "normalized": any(a["name"] == g["name"] for a in ONTOLOGY["assets"]), "aliases": sorted(g["aliases"]), "target": g["target"], "modality": g["modality"], "trialCount": len(unique_trials), "activeTrialCount": g["active"], "recruitingTrialCount": g["recruiting"], "highestPhase": max(g["phases"] or {"NA"}, key=lambda x: PHASE_ORDER.get(x, 0)), "sponsors": sorted(g["sponsors"]), "settings": sorted(g["settings"]), "statusCounts": dict(statuses), "trialIds": unique_trials})
    return sorted(result, key=lambda x: (-x["activeTrialCount"], -x["trialCount"], x["name"].lower()))


def snapshot_changes(
    trials: list[dict],
    previous: list[dict] | None,
    now: str,
    previous_events: list[dict] | None = None,
) -> list[dict]:
    events = []
    current_map = {t["nctId"]: t for t in trials}
    previous_map = {t["nctId"]: t for t in previous or []}
    if previous:
        for nct, trial in current_map.items():
            old = previous_map.get(nct)
            if not old:
                events.append({"type":"NEW_STUDY", "severity":"medium", "title":f"New study registered: {trial['title']}", "detail":f"{trial['sponsor']} added a {', '.join(trial['phases']) or 'phase not reported'} study.", "date":trial.get("firstPosted") or now[:10], "nctId":nct})
            else:
                fields = ("status", "primaryCompletionDate", "hasResults")
                changes = [{"field": field, "before": old.get(field), "after": trial.get(field)} for field in fields if old.get(field) != trial.get(field)]
                if changes:
                    kind = "STATUS_CHANGE" if old.get("status") != trial.get("status") else "RESULTS_POSTED" if trial.get("hasResults") and not old.get("hasResults") else "DATE_CHANGE" if old.get("primaryCompletionDate") != trial.get("primaryCompletionDate") else "RECENT_UPDATE"
                    severe = "high" if trial["status"] in {"TERMINATED", "WITHDRAWN", "SUSPENDED"} else "medium"
                    labels = {"status": "Status", "primaryCompletionDate": "Primary completion", "hasResults": "Results posted"}
                    detail = "; ".join(f"{labels[item['field']]}: {item['before'] if item['before'] is not None else 'not reported'} → {item['after'] if item['after'] is not None else 'not reported'}" for item in changes)
                    events.append({"type": kind, "severity": severe, "title": f"Study updated: {trial['title']}", "detail": detail, "changes": changes, "date": trial.get("lastUpdated") or now[:10], "nctId": nct})
                elif old.get("lastUpdated") != trial.get("lastUpdated"):
                    events.append({"type": "RECENT_UPDATE", "severity": "low", "title": f"Registry update: {trial['title']}", "detail": "The registry posted a record revision. No status, primary-completion date or results-posting change was detected in the tracked fields.", "date": trial.get("lastUpdated") or now[:10], "nctId": nct})
    if not previous:
        dated = sorted([t for t in trials if t.get("lastUpdated")], key=lambda x: x["lastUpdated"], reverse=True)
        for trial in dated[:16]:
            severity = "high" if trial["status"] in {"TERMINATED", "SUSPENDED", "WITHDRAWN"} or "PHASE3" in trial["phases"] else "medium" if trial["status"] == "RECRUITING" else "low"
            events.append({"type":"RECENT_UPDATE", "severity":severity, "title":f"Registry update: {trial['title']}", "detail":f"{trial['sponsor']} updated this {', '.join(trial['phases']).replace('_', ' ').title()} record; current status is {trial['status'].replace('_', ' ').title()}.", "date":trial["lastUpdated"], "nctId":trial["nctId"]})
    for event in events:
        event["id"] = slug(f"{event['type']}-{event.get('nctId')}-{event['date']}")
        event["sourceUrl"] = f"https://clinicaltrials.gov/study/{event.get('nctId')}"
        event["observedAt"] = now

    # Retain accepted events so a quiet refresh does not erase the recent-change
    # history. Prefer explicit status/new-study events over generic record
    # updates for the same study and date.
    type_priority = {"RECENT_UPDATE": 0, "NEW_STUDY": 1, "DATE_CHANGE": 2, "RESULTS_POSTED": 3, "STATUS_CHANGE": 4}
    merged = {}
    for event in [*(previous_events or []), *events]:
        identity = (event.get("nctId") or event["id"], event["date"])
        accepted = merged.get(identity)
        if not accepted or type_priority.get(event["type"], 0) >= type_priority.get(accepted["type"], 0):
            merged[identity] = event
    events = list(merged.values())
    severity_order = {"high": 0, "medium": 1, "low": 2}
    events.sort(key=lambda e: severity_order[e["severity"]])
    events.sort(key=lambda e: type_priority.get(e["type"], 0), reverse=True)
    events.sort(key=lambda e: e["date"], reverse=True)
    return events[:50]


def build_summary(trials: list[dict], assets: list[dict], now: str, version: str) -> dict:
    active = [t for t in trials if t["studyType"] == "INTERVENTIONAL" and t["status"] in ACTIVE]
    def ranked(counter, limit=12):
        return [{"name": k, "value": v} for k, v in counter.most_common(limit)]
    phase_counts, status_counts, sponsors = Counter(), Counter(), Counter()
    target_counts, modality_counts = Counter(), Counter()
    for trial in active:
        phase_counts.update(trial["phases"]); status_counts[trial["status"]] += 1; sponsors[trial["sponsor"]] += 1
        target_counts.update({i.get("target", "Unclassified") for i in trial["interventions"] if i["type"] in {"DRUG", "BIOLOGICAL", "COMBINATION_PRODUCT"}})
        modality_counts.update({i.get("modality", "Unclassified") for i in trial["interventions"] if i["type"] in {"DRUG", "BIOLOGICAL", "COMBINATION_PRODUCT"}})
    phase_labels = {"PHASE1":"Phase 1", "PHASE2":"Phase 2", "PHASE3":"Phase 3", "PHASE4":"Phase 4", "EARLY_PHASE1":"Early Phase 1", "NA":"Not applicable"}
    counts_by_phase = [{"name": phase_labels.get(p, p), "value": phase_counts[p]} for p in ["EARLY_PHASE1", "PHASE1", "PHASE2", "PHASE3", "PHASE4", "NA"] if phase_counts[p]]
    today = now[:10]
    upcoming = sorted([{"nctId":t["nctId"], "title":t["title"], "date":t["primaryCompletionDate"], "phase":max(t["phases"] or ["NA"], key=lambda x: PHASE_ORDER.get(x,0)), "sponsor":t["sponsor"]} for t in active if date_in_window(t.get("primaryCompletionDate"), date.fromisoformat(today), add_months(date.fromisoformat(today), 18))], key=lambda x:x["date"])[:20]
    target_counts.pop("Unclassified", None); modality_counts.pop("Unclassified", None)
    return {"generatedAt":now, "sourceRetrievedAt":now, "datasetVersion":version, "trialCount":len(trials), "activeTrialCount":len(active), "recruitingTrialCount":sum(t["studyType"] == "INTERVENTIONAL" and t["status"] == "RECRUITING" for t in trials), "phase23ActiveCount":sum(bool({"PHASE2","PHASE3"} & set(t["phases"])) for t in active), "assetCount":len(assets), "sponsorCount":len({t["sponsor"] for t in trials}), "resultsTrialCount":sum(t["hasResults"] for t in trials), "countsByPhase":counts_by_phase, "countsByStatus":ranked(status_counts), "countsByTarget":ranked(target_counts), "countsByModality":ranked(modality_counts), "topSponsors":ranked(sponsors), "upcomingMilestones":upcoming, "methodology":{"query":QUERY, "scope":"All returned registry records; headline metrics use interventional studies with recruiting, active-not-recruiting, not-yet-recruiting or enrolling-by-invitation status.", "source":"https://clinicaltrials.gov/data-api/api"}}


def write_json(path: Path, value) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")


def require_complete_sources(sources: list[dict]) -> None:
    failed = [source["name"] for source in sources if source["status"] != "current"]
    if failed:
        raise RuntimeError(f"Refresh not published: retrieval failed for {', '.join(failed)}. The existing snapshot is unchanged.")


def build_snapshot() -> None:
    ncbi_contact()
    OUT.mkdir(parents=True, exist_ok=True)
    previous = json.loads(PREVIOUS.read_text()) if PREVIOUS.exists() else None
    previous_events = json.loads(PREVIOUS_CHANGES.read_text()) if PREVIOUS_CHANGES.exists() else None
    source_path = OUT / "sources.json"
    previous_sources = {source["id"]: source for source in json.loads(source_path.read_text()).get("sources", [])} if source_path.exists() else {}
    source_states = []
    def record_sources(ids: list[tuple[str, str]], success: bool, last_success: str | None, message: str | None = None) -> None:
        for source_id, name in ids:
            source_states.append({"id": source_id, "name": name, "status": "current" if success else "fallback", "attemptedAt": now, "lastSuccessAt": now if success else previous_sources.get(source_id, {}).get("lastSuccessAt") or last_success, **({"message": message} if message else {})})
    raw = fetch_studies()
    trials = sorted((normalize(x) for x in raw), key=lambda x: (x.get("lastUpdated") or "", x["nctId"]), reverse=True)
    if len(trials) < max(1000, 0.95 * len(previous or [])) or any(
        not clinical_sources.NCT.fullmatch(t.get("nctId") or "") or not isinstance(t["hasResults"], bool)
        or not t["lastUpdated"] or t["title"] == "Untitled study" or t["studyType"] == "UNKNOWN" for t in trials
    ):
        raise RuntimeError(f"Validation failed before write: {len(trials)} records")
    version = hashlib.sha256(json.dumps(trials, sort_keys=True).encode()).hexdigest()[:12]
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    if previous and (trials[0]["lastUpdated"] < previous[0]["lastUpdated"] or
                     sum(t["hasResults"] for t in trials) < sum(t["hasResults"] for t in previous) * 0.95):
        raise RuntimeError("ClinicalTrials.gov results or latest revision regressed")
    if (date.fromisoformat(now[:10]) - date.fromisoformat(trials[0]["lastUpdated"])).days > 14:
        raise RuntimeError("ClinicalTrials.gov latest revision is over 14 days old")
    record_sources([("clinicaltrials", "ClinicalTrials.gov")], True, None)
    assets = make_assets(trials)
    changes = snapshot_changes(trials, previous, now, previous_events)
    summary = build_summary(trials, assets, now, version)
    write_json(OUT / "trials.json", trials); write_json(OUT / "assets.json", assets)
    write_json(OUT / "changes.json", changes); write_json(OUT / "summary.json", summary)
    try:
        fda_events = fetch_fda_events()
        prior = intelligence.load(OUT, "regulatory", REGULATORY)
        if fda_events[0]["date"] < prior[0]["date"]:
            raise RuntimeError("Latest FDA notification regressed")
        fresh = {(e["date"], e["sourceUrl"]) for e in fda_events}
        regulatory = fda_events + [x for x in prior if (x["date"], x["sourceUrl"]) not in fresh
                                  and x["id"] not in {e["id"] for e in fda_events}]
        regulatory.sort(key=lambda x: x["date"], reverse=True)
        record_sources([("fda", "FDA approval notifications")], True, None)
    except Exception as exc:
        print(f"FDA refresh warning; retaining previous records: {exc}", file=sys.stderr)
        regulatory_path = OUT / "regulatory.json"
        regulatory = json.loads(regulatory_path.read_text()) if regulatory_path.exists() else sorted(REGULATORY, key=lambda x: x["date"], reverse=True)
        record_sources([("fda", "FDA approval notifications")], False, None, "Latest retrieval failed; retained earlier records. Coverage may be incomplete.")
    write_json(OUT / "regulatory.json", regulatory)
    evidence = json.loads((OUT / "evidence.json").read_text()) if (OUT / "evidence.json").exists() else {}
    try:
        evidence.update(fetch_pubmed_evidence())
        write_json(OUT / "evidence.json", evidence)
        record_sources([("pubmed", "PubMed")], True, None)
    except Exception as exc:
        if not (OUT / "evidence.json").exists():
            raise
        print(f"PubMed refresh warning; retaining accepted evidence snapshot: {type(exc).__name__}", file=sys.stderr)
        retained = json.loads((OUT / "evidence.json").read_text())
        record_sources([("pubmed", "PubMed")], False, retained.get("generatedAt"), "Literature retrieval failed; retained earlier literature records.")
    try:
        evidence.update(fetch_nih_grants())
        write_json(OUT / "evidence.json", evidence)
        record_sources([("nih", "NIH RePORTER")], True, None)
    except Exception as exc:
        if not evidence.get("grants"):
            raise
        print(f"NIH refresh warning; retaining accepted funding snapshot: {exc}", file=sys.stderr)
        record_sources([("nih", "NIH RePORTER")], False, evidence.get("grantsGeneratedAt") or evidence.get("generatedAt"), "Funding retrieval failed; retained earlier funding records.")
    try:
        market_context = fetch_market_context()
        write_json(OUT / "market-context.json", market_context)
        record_sources([("dailymed", "DailyMed"), ("ema", "European Medicines Agency"), ("shortages", "FDA shortage records")], True, None)
    except Exception as exc:
        if not (OUT / "market-context.json").exists():
            raise
        print(f"Market-context refresh warning; retaining accepted snapshot: {exc}", file=sys.stderr)
        retained = json.loads((OUT / "market-context.json").read_text())
        record_sources([("dailymed", "DailyMed"), ("ema", "European Medicines Agency"), ("shortages", "FDA shortage records")], False, retained.get("generatedAt"), "Market-source retrieval failed; retained earlier label, European medicine and shortage records.")
    evidence = json.loads((OUT / "evidence.json").read_text())
    market_context = json.loads((OUT / "market-context.json").read_text())
    strategic = build_strategic_intelligence(trials, assets, summary, evidence, now)
    write_json(OUT / "strategic.json", strategic)
    write_json(source_path, {"generatedAt": now, "sources": source_states})
    require_complete_sources(source_states)
    print(f"Built {len(trials):,} trials, {len(assets):,} assets, version {version}")


def main() -> None:
    global OUT, PREVIOUS, PREVIOUS_CHANGES
    published = OUT
    old_previous, old_changes = PREVIOUS, PREVIOUS_CHANGES
    # Fetch into a staging directory so an unavailable source cannot modify the
    # accepted files, even when the script is run directly outside Actions.
    backup = published.with_name("." + published.name + "-last-good")
    if backup.exists() and not published.exists():
        backup.rename(published)
    if backup.exists():
        # Both names are present only after the validated replacement landed.
        if not (published / "summary.json").exists():
            raise RuntimeError(f"Check interrupted rotation at {backup} before retrying")
        shutil.rmtree(backup)
    with tempfile.TemporaryDirectory(prefix=".myeloma-refresh-", dir=published.parent) as folder:
        staged = Path(folder) / "data"
        shutil.copytree(published, staged)
        OUT, PREVIOUS, PREVIOUS_CHANGES = staged, staged / "trials.json", staged / "changes.json"
        try:
            build_snapshot()
            if (staged / "trials.json").exists():
                intelligence.build(staged, published, intelligence.load(staged, "summary")["generatedAt"], FdaTableParser)
            if __package__:
                from . import validate_data
            else:
                import validate_data
            previous_data = validate_data.DATA
            try:
                validate_data.DATA = staged
                validate_data.main()
            finally:
                validate_data.DATA = previous_data
            # Same-filesystem directory renames prevent a mix of two generations.
            published.rename(backup)
            try:
                staged.rename(published)
            except BaseException:
                backup.rename(published)
                raise
            shutil.rmtree(backup)
        finally:
            OUT, PREVIOUS, PREVIOUS_CHANGES = published, old_previous, old_changes


if __name__ == "__main__":
    main()

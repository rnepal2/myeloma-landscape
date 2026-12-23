"""Offline refresh contract and failure injection tests."""

import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import clinical_sources as src, intelligence as intel, refresh_data as refresh
from scripts.test_refresh_data import sample_trial

NOW = "2027-01-11T15:30:00Z"
BEFORE = "2027-01-04T15:30:00Z"


class EventTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)
        self.previous = self.path / "prior"
        self.previous.mkdir()
        self.trial = sample_trial(
            title="Mezigdomide for multiple myeloma",
            phases=["PHASE3"],
            interventions=[refresh.classify_intervention("CC-92480", "DRUG")],
            lastUpdated="2027-01-08",
            sourceUrl="https://clinicaltrials.gov/study/NCT00000001",
        )
        self.records = dict(studies={}, labels={}, obligations={}, queued=0)
        for folder in (self.path, self.previous):
            refresh.write_json(folder / "summary.json", {"generatedAt": BEFORE})
            refresh.write_json(folder / "regulatory.json", [])
            refresh.write_json(folder / "evidence.json", {"publications": [{"pmid": "1"}]})
            refresh.write_json(folder / "trials.json", [self.trial])

    def run_comparison(self, trials, now=NOW):
        return intel.compare(self.path, self.previous, {t["nctId"]: t for t in trials}, self.records, [], now)

    def test_quiet_and_renamed_keep_history(self):
        result = self.run_comparison([dict(self.trial, title="New name for multiple myeloma")])
        self.assertEqual([], result["current"])
        self.assertTrue(result["history"])

    def test_sequential_change_then_quiet(self):
        changed = dict(self.trial, status="SUSPENDED")
        one = self.run_comparison([changed])
        self.assertEqual(len(one["current"]), 1)
        self.assertIn("Suspended", one["history"][0]["detail"])
        self.assertEqual(one, self.run_comparison([changed]))
        refresh.write_json(self.previous / "trials.json", [changed])
        refresh.write_json(self.previous / "intelligence.json", one)
        refresh.write_json(self.previous / "summary.json", {"generatedAt": NOW})
        self.assertEqual(one, self.run_comparison([changed]))
        two = self.run_comparison([changed], "2027-01-18T15:30:00Z")
        self.assertEqual(two["current"], [])
        self.assertEqual(two["history"], one["history"])

    def test_missing_then_returning_is_not_a_new_study(self):
        first = self.run_comparison([])
        self.assertEqual([], first["current"])
        refresh.write_json(self.previous / "intelligence.json", first)
        refresh.write_json(self.previous / "trials.json", [dict(self.trial, nctId="NCT00000002")])
        self.assertEqual([], self.run_comparison([self.trial])["current"])

    def test_results_and_status_one_event(self):
        result = self.run_comparison(
            [dict(self.trial, status="COMPLETED", hasResults=True, resultsFirstPosted="2027-01-07")]
        )
        self.assertEqual(len(result["current"]), 1)
        event = result["history"][0]
        self.assertEqual("Results posted", event["kind"])
        self.assertEqual("2027-01-07", event["date"])
        self.assertIn("completed", event["detail"])

    def test_new_fda_notice_deduplicates_pmr_without_promoting_a_line(self):
        event = dict(
            id="fda-new",
            date="2027-01-08",
            title="FDA approves CC-92480 in multiple myeloma",
            sourceUrl="https://www.fda.gov/a",
        )
        refresh.write_json(
            self.path / "regulatory.json", [event, dict(event, title="FDA approves mezigdomide", id="b")]
        )
        self.records["obligations"] = {
            "FDA": {
                "items": {
                    "a": dict(
                        product="Mezigdomide", indication="Example", assetId="mezigdomide", date=event["date"]
                    )
                }
            }
        }
        result = self.run_comparison([self.trial])
        self.assertEqual(result["current"], ["fda:mezigdomide:2027-01-08"])
        self.assertEqual(result["lines"], [])
        self.assertEqual(result["reviewedAsOf"], src.REVIEW["reviewedAsOf"])

    def test_requirements_are_revisions_not_new_approvals(self):
        row = dict(
            product="Example",
            assetId="teclistamab",
            date="2024-01-04",
            requirement="Changed",
            projected="2028-02-03",
        )
        self.records["obligations"] = {"FDA": {"items": {"a": row}}}
        old = copy.deepcopy(self.records)
        old["obligations"]["FDA"]["items"]["a"]["requirement"] = "Original"
        refresh.write_json(self.previous / "records.json", old)
        result = self.run_comparison([self.trial])
        self.assertEqual("FDA requirement", result["history"][0]["kind"])

    def test_duplicate_doi_and_older_primary_report(self):
        paper = dict(
            pmid="2",
            title=self.trial["title"],
            date="2026-09-11",
            doi="10.1/Trial",
            types=["Randomized Controlled Trial"],
            ncts=[self.trial["nctId"]],
            sourceUrl="https://pubmed.ncbi.nlm.nih.gov/2/",
        )
        refresh.write_json(
            self.path / "evidence.json",
            {"publications": [paper, dict(paper, pmid="3", doi="https://doi.org/10.1/TRIAL")]},
        )
        result = self.run_comparison([self.trial])
        self.assertEqual(result["current"], ["10.1/trial"])
        event = next(x for x in result["history"] if x["id"] == "10.1/trial")
        self.assertEqual(event["date"], paper["date"])
        self.assertEqual(event["observedAt"], NOW)

    def test_no_events_on_empty_initial_comparison(self):
        (self.previous / "summary.json").unlink()
        self.assertFalse(self.run_comparison([dict(self.trial, status="WITHDRAWN")])["current"])

    @patch("sys.stderr")
    @patch("time.sleep")
    def test_malformed_or_unavailable_retains_prior(self, _sleep, _stderr):
        refresh.write_json(self.path / "market-context.json", {"dailyMedLabels": []})
        old = dict(date="2026-11-01", name="Original title", outcomes=[{"endpoint": "Original outcome"}])
        self.records["studies"][self.trial["nctId"]] = old
        self.records["obligations"] = {"FDA": {"items": {"x": {"id": "accepted"}}}}
        refresh.write_json(self.previous / "records.json", self.records)

        def broken(url):
            if url.startswith(src.CT_URL):
                return b'{"protocolSection":{}}'
            raise TimeoutError()

        records, issues = intel.enrich(
            self.path, self.previous, {self.trial["nctId"]: self.trial}, NOW, refresh.FdaTableParser, broken
        )
        self.assertEqual(records["obligations"], self.records["obligations"])
        self.assertEqual(dict(old, stale=True), records["studies"][self.trial["nctId"]])
        self.assertEqual({"unavailable", "pending review"}, {i["status"] for i in issues})

    @patch("sys.stderr")
    @patch("time.sleep")
    def test_lost_results_are_retained_and_flagged(self, _sleep, _stderr):
        refresh.write_json(self.path / "market-context.json", {"dailyMedLabels": []})
        old = dict(date="2026-11-01", outcomes=[{"endpoint": "Previous result"}])
        uid = self.trial["nctId"]
        self.records["studies"][uid] = old
        refresh.write_json(self.previous / "records.json", self.records)

        def read(url):
            if url.startswith(src.CT_URL):
                return b"{}"
            raise TimeoutError()

        with patch.object(src, "parse_study", return_value=dict(date=self.trial["lastUpdated"], outcomes=[])):
            records, issues = intel.enrich(
                self.path, self.previous, {uid: self.trial}, NOW, refresh.FdaTableParser, read
            )
        self.assertEqual(dict(old, stale=True), records["studies"][uid])
        self.assertIn(uid, records["retry"])
        self.assertTrue(
            any(i["id"] == uid and i["status"] == "pending review" and i["retained"] for i in issues)
        )

    @patch("sys.stderr")
    @patch("time.sleep")
    def test_outage_limits_requests_per_host(self, _sleep, _stderr):
        refresh.write_json(self.path / "market-context.json", {"dailyMedLabels": []})
        trials = {f"NCT{i:08d}": dict(self.trial, nctId=f"NCT{i:08d}") for i in range(10)}
        attempted = []

        def read(url):
            attempted.append(url)
            raise TimeoutError()

        records, issues = intel.enrich(self.path, self.previous, trials, NOW, refresh.FdaTableParser, read)
        self.assertEqual(3, sum(url.startswith(src.CT_URL) for url in attempted))
        self.assertIn(src.AA_URL, attempted)
        self.assertEqual(set(trials), set(records["retry"]))
        self.assertEqual(10, len([i for i in issues if i["id"] in trials]))


class SourceTests(unittest.TestCase):
    def test_explicit_prior_lines_only(self):
        def parse(value):
            return src.eligibility(
                "Inclusion Criteria:\n* " + value + "\nExclusion Criteria:\n* 3 prior lines of therapy"
            )

        self.assertEqual(3, parse("Received 1 to 3 prior lines of therapy.")["maxPrior"])
        for ambiguous in [
            "One prior drug",
            "Three prior cycles",
            "1-3 prior regimens",
            "1-3 prior lines of therapy or transplant",
            "1-3 prior lines of therapy\n* 3-4 prior lines of therapy",
        ]:
            self.assertIsNone(parse(ambiguous))

    def test_registry_groups_and_uncertainty_are_not_pooled(self):
        m = dict(
            type="PRIMARY",
            title="Endpoint",
            timeFrame="Week 1",
            unitOfMeasure="percent",
            groups=[dict(id="A", title="Group A")],
            denoms=[dict(units="Participants", counts=[dict(groupId="A", value="31")])],
            classes=[
                dict(
                    categories=[
                        dict(measurements=[dict(groupId="A", value="NA", lowerLimit="NA", upperLimit="NA")])
                    ]
                )
            ],
        )
        raw = {"resultsSection": {"outcomeMeasuresModule": {"outcomeMeasures": [m]}}}
        row = src.primary_results(raw)[0]["values"][0]
        self.assertEqual((row["n"], row["value"], row["lower"]), ("31", "NA", "NA"))
        m["denoms"][0]["counts"][0]["groupId"] = "B"
        with self.assertRaises(ValueError):
            src.primary_results(raw)

    def test_pubmed_article_link_is_explicit(self):
        xml = b"<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>7</PMID><Article><PublicationType>Clinical Trial</PublicationType><AbstractText>NCT00000003</AbstractText></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>"
        self.assertEqual(["NCT00000003"], src.parse_publications(xml, ["7"])["7"]["ncts"])
        with self.assertRaises(ValueError):
            src.parse_publications(xml, ["7", "8"])

    def test_spl_version_mismatch(self):
        xml = b'<document><setId root="label"/><versionNumber value="4"/><effectiveTime value="20261201"/><section><code code="34067-9"/><text>multiple myeloma</text><excerpt>duplicate</excerpt></section></document>'
        label = dict(
            setId="label",
            version=4,
            asset="Teclistamab",
            publishedDate="2026-12-08",
            sourceUrl="https://dailymed.nlm.nih.gov/",
        )
        self.assertEqual("multiple myeloma", src.parse_label(xml, label)["text"])
        with self.assertRaises(ValueError):
            src.parse_label(xml, dict(label, version=5))

    def test_ongoing_approval_columns(self):
        row = ["Lynozyfic", "Multiple myeloma", "7/2/2025", "4848-1: Confirm benefit", "6/30/2027"]
        pmr = next(iter(src.parse_obligations([row]).values()))
        self.assertEqual(("linvoseltamab", "2027-06-30"), (pmr["assetId"], pmr["projected"]))
        with self.assertRaises(ValueError):
            src.parse_obligations([row, row])

    def test_interruption_before_second_rename_recovers(self):
        with tempfile.TemporaryDirectory() as tmp:
            published = Path(tmp) / "data"
            backup = Path(tmp) / ".data-last-good"
            backup.mkdir()
            refresh.write_json(backup / "summary.json", {"original": True})
            with (
                patch.object(refresh, "OUT", published),
                patch.object(refresh, "build_snapshot", side_effect=KeyboardInterrupt),
            ):
                with self.assertRaises(KeyboardInterrupt):
                    refresh.main()
            self.assertTrue(intel.load(published, "summary")["original"])
            self.assertFalse(backup.exists())

    def test_corrupt_brief_rejected(self):
        payload = {p.stem: json.loads(p.read_text()) for p in refresh.OUT.glob("*.json")}
        payload["intelligence"]["current"].append("unknown")
        with self.assertRaisesRegex(ValueError, "orphan"):
            intel.validate(payload)


class SnapshotChecks(unittest.TestCase):
    def test_phase3_counts_and_dates_must_match_trial_links(self):
        from scripts import validate_data

        with tempfile.TemporaryDirectory() as tmp, patch.object(validate_data, "DATA", Path(tmp)):
            for source in refresh.OUT.glob("*.json"):
                if source.name != "strategic.json":
                    (Path(tmp) / source.name).symlink_to(source)
            path = Path(tmp) / "strategic.json"
            strategic = intel.load(refresh.OUT, "strategic")
            row = strategic["targetLandscape"][0]
            row["phase3Trials"] += 1
            refresh.write_json(path, strategic)
            with self.assertRaisesRegex(SystemExit, "target Phase 3 count"):
                validate_data.main()
            row["phase3Trials"] -= 1
            dates = strategic["lateStageMilestones"]
            if dates:
                dates.append(dates[0])
                refresh.write_json(path, strategic)
                with self.assertRaisesRegex(SystemExit, "duplicate studies"):
                    validate_data.main()
                dates.pop()
                dates[0]["date"] = "1900-01-01"
                refresh.write_json(path, strategic)
                with self.assertRaisesRegex(SystemExit, "registry dates"):
                    validate_data.main()

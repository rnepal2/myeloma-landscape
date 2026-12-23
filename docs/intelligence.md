# Clinical intelligence and refresh operations

## How a change reaches the site

1. The Monday job checks out the last accepted snapshot. `scripts/refresh_data.py` copies it into a temporary sibling directory, rebuilds the seven core feeds and calculates activity measures. The original directory remains available for comparison.
2. `scripts/clinical_sources.py` parses source records. `scripts/intelligence.py` updates the extract cache, compares full snapshots, builds the event ledger and derives eligible study rows. No model, external database or weekly editorial pass is required.
3. `scripts/validate_data.py` checks the staged files. After validation, the old directory is renamed to `public/.data-last-good`, the staged directory becomes `public/data` and the temporary backup is removed. Git retains earlier accepted versions. Run only one local writer at a time.
4. The [refresh job](../.github/workflows/refresh-data.yml) validates again, summarizes exceptions, lints, tests, type-checks and builds before committing only `public/data`. GitHub schedules the workflow from the default branch at 07:17 America/New_York on Monday. Manual dispatch writes to the selected ref. The NCBI contact comes from the existing Actions secret `NCBI_EMAIL`.
5. Cloudflare Pages uses the existing production branch integration and Vite output in `dist`. The build prerenders the six public paths. React loads the route's JSON on navigation. Only Evidence and Regulatory request the larger extract file. No separate deployment command runs in the refresh job.

## Data contracts

| File | Identity and responsibility |
| --- | --- |
| [ontology.json](../config/ontology.json) | Canonical therapy names and aliases, target families and modalities. Stable clinical IDs are lowercase hyphenated names. Preserve IDs when adding aliases. Unknown interventions stay in the registry. |
| [reviewed.json](../config/reviewed.json) | Clinical assets, indication or trial rows, analyses and dated obligations. Each row carries its own source. Multiple analyses may share an NCT. Only reviewed rows can assert a US approved line. |
| [monitor.json](../config/monitor.json) | Priority NCTs and the identifiers, dates, URLs and SHA-256 digests of selected FDA PDFs. |
| `trials.json`, `assets.json` | NCT, registered status, dates, intervention names, lead sponsor and sponsor class. Directory assets retain their NCT links. Sponsor text is whitespace-normalized. Subsidiaries are kept distinct. |
| `changes.json`, `strategic.json`, `summary.json` | Up to 50 recent registry changes, broader landscape measures and snapshot counts. The brief compares the underlying records independently of that limit. |
| `evidence.json` | PMID, DOI, report metadata, explicit trial mentions and source links, plus NIH application IDs and funding data. |
| `regulatory.json`, `market-context.json` | Dated FDA notices, DailyMed label versions, EMA records and presentation-specific FDA shortage records. Supply and EMA records confer no US indication. |
| `records.json` | Last accepted extracts by NCT, SPL set ID, FDA requirement table and monitored document ID. A retained extract keeps its source date and check time. Retry IDs and queue depth support incremental retrieval. |
| `intelligence.json` | Schema 1. The current brief is a list of IDs in the dated event history. Each event has a source, event date, first observation timestamp, linked asset IDs and optional NCT. Also includes matrix additions, study index, ongoing obligations, missing NCTs and exceptions. |
| `sources.json` | Retrieval status and last successful snapshot timestamp for all seven core feeds. |

The [frontend types](../src/data/clinical-intelligence.ts) describe the presentation fields. The UTC run timestamp identifies the snapshot, while study revisions, results posting dates, publication dates, SPL effective dates, FDA actions and reporting deadlines have separate meanings. `reviewedAsOf` is an independent clinical verification date. Only change it when the reviewed assertions have been checked against their sources.

## Source rules

- [ClinicalTrials.gov v2](https://clinicaltrials.gov/data-api/api) supplies the condition query and detail records. A prominent trial signal requires an interventional phase 2 or 3 drug or biologic study and a myeloma title match. The brief captures phase 3 entries, transitions, phase 2 stops, newly posted results and observed primary outcome revisions. A simultaneous results and status change appears together. A renamed or returning NCT does not become a new trial. Primary completion is a registry estimate, with no assumed readout.
- Up to 20 detailed study requests per run prioritize new results, selected studies, revisions and a limited retry set before backfill. Unchanged NCT revision and results flags reuse the accepted record. Primary measurements must join a reported group to its own participant count. Preserve source units, category, analysis population, endpoint definition, time frame, reported limits, comparisons and missing-value tokens where supplied. Never use enrollment as a substitute denominator.
- The Pipeline matrix uses explicit prior-line bounds. One prior line maps to 2L. The final column groups 5L and later. Additional rows require an active randomized phase 3 study, an identified experimental arm distinct from a shared backbone, a named therapy in the title and an unambiguous inclusion criterion. Retained stale extracts do not generate rows. The matrix shows study eligibility separately from the reviewed approval rows. Other eligibility criteria still apply. A blank indicates limited coverage.
- [FDA oncology notices](https://www.fda.gov/drugs/resources-information-approved-drugs/oncology-cancerhematologic-malignancies-approval-notifications) and the [ongoing accelerated approvals table](https://www.fda.gov/drugs/resources-information-approved-drugs/ongoing-cancer-accelerated-approvals) supply actions, indications and requirements. Mapped decisions use the lead asset and date to reconcile notices, ongoing listings and reviewed decisions. A same-day group may cover several regimens. Individual indications remain separate in Regulatory. Changed requirements use the listing identity and a content digest. A disappearing listing leaves resolution unverified. PDF checks detect changes to pinned files only.
- [DailyMed SPL](https://dailymed.nlm.nih.gov/dailymed/app-support-web-services.cfm) uses a matching set ID and version. For exact product matches the parser extracts the full myeloma indications section (LOINC 34067-9), including subsections, without repeating the highlights. Changed section text prompts review. A nearby FDA signal for that asset within 14 days suppresses a second headline. These heuristics can group separate actions or miss notices with no known alias.
- [PubMed](https://pubmed.ncbi.nlm.nih.gov/) supplies a rolling sample of 200 recent title matches. One batched XML request adds publication type, electronic date if available and explicit NCT mentions in abstracts or accession numbers. A trial report requires a clinical trial publication type and one matching registry ID. Normalized DOI and PMID identify repeat reports. An older paper may be newly indexed. Study mentions alone do not prove a primary analysis. The workflow never derives efficacy from abstracts.
- [NIH RePORTER](https://reporter.nih.gov/), [EMA](https://www.ema.europa.eu/en/medicines) and [FDA shortages](https://dps.fda.gov/drugshortages) supply context, outside the clinical brief. Methodology documents their query scope.

An initial baseline has no comparison. On migration, dated reviewed events at or after the previous snapshot date can enter the first comparison. Older reviewed history and the initial detail backfill do not produce a stream of new headlines. An unchanged subsequent snapshot has an empty brief. An exact replay with the same run ID retains that run's comparison. Git history preserves previous sets of current IDs.

## Validation and recovery

- Core retrieval uses paced requests, bounded retries and backoff. Detail requests are spaced by 550 ms, retry transient failures up to three attempts and stop contacting a host after three consecutive transport failures in that run. The scheduled job can retry the whole refresh once after 30 seconds. Do not loop live refreshes for testing.
- Core failure blocks publication. Checks include at least 1,000 registry studies, at least 95% of previous registry and posted-result counts, no regression of the newest registry or FDA date, a registry revision within 14 days, complete manifests, sample floors, unique IDs, linked counts and reproducible matrix rows. A failed Action leaves the previous deployment online. A static page cannot immediately report a rejected run. The client flags snapshots older than nine days.
- An individual extraction error records the URL and ID, flags unavailable or pending review, and retains the prior extract when available. A previously posted result disappearing, a version mismatch, a changed PDF or an ambiguous denominator triggers this path. Check Methodology and the job summary. A pending backfill is distinct from a failed extraction.
- For a transient outage, check the source first and rerun once it recovers. For a parser change, inspect the failing source ID, add a small regression fixture and rerun the checks below. For changed FDA prose, verify the applicable indication, population, status and dates before updating the corresponding reviewed claims or monitored digest. Never advance a review date just to clear a warning.
- If interrupted between directory renames, the next refresh restores the backup when the destination is absent. If both directories exist and the destination lacks its summary, preserve both and inspect before continuing. For an accepted bad snapshot, restore the complete `public/data` directory from a compatible known-good commit on a review branch and rerun validation. Avoid mixing generations. A rejected push requires a fresh checkout and comparison against the latest accepted data.

```bash
npm ci
npm run data:check
npm run lint
npm test
npm run typecheck
npm run build
npm run preview -- --host 127.0.0.1 --port 4186
```

## Verification sample for the December 23 UTC snapshot

The local run used live source captures and replayed those responses through the staging and validation code twice without re-querying providers. Compared with December 21, the first pass produced three developments. The second produced zero, retained history and advanced study extraction from 20 to 40. The committed first pass has 8 studies with posted primary outcomes, 19 label sections, 4 ongoing FDA listings and 587 study candidates still queued. The reviewed set covers 9 assets and 11 analyses as of December 22. These counts describe this snapshot only.

1. The [December 21 FDA letter, pages 1–2](https://www.fda.gov/media/197473/download?attachment=) grants accelerated approval for anitocabtagene autoleucel after at least three prior lines including a PI, IMiD and anti-CD38 antibody in adults with relapsed or refractory multiple myeloma. The confirmatory study completion and final report dates are December 31, 2031 and December 31, 2032 respectively. [iMMagine-3](https://clinicaltrials.gov/study/NCT06413498) studies one to three prior lines. Its eligibility supports a study row only.
2. The [FDA label, section 14](https://www.fda.gov/media/197454/download?attachment=) reports 107 responses among 113 efficacy-evaluable patients (95%, 95% CI 88.8–98.0) and 83% among all 129 leukapheresed patients (95% CI 75.3–89.0). The [published analysis](https://pubmed.ncbi.nlm.nih.gov/43183165/) uses 117 treated at the recommended dose. Evidence keeps those populations separate. No cross-trial ranking follows.
3. [MajesTEC-3](https://clinicaltrials.gov/study/NCT05083169?tab=results) first posted results December 22. The primary progression-free survival groups have 291 and 296 participants. The extract preserves registry NA values. [NCT08006804](https://clinicaltrials.gov/study/NCT08006804) was first posted December 22 as a randomized phase 3 trial, then listed as not yet recruiting. These are separate registry events.

The branch was built and exercised locally. After an authorized release, confirm the hosted Action summary, accepted data commit, Cloudflare build and served snapshot timestamps agree. The local checks cannot verify repository secret configuration, branch protections or the hosted deployment.

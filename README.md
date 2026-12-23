# Myeloma Landscape

[Open the website](https://myeloma-landscape.pages.dev/)

A public view of the multiple myeloma development landscape: registered trials, therapies, sponsors, literature, funding, regulatory actions, labels, and supply records.

## Sources

- ClinicalTrials.gov
- PubMed
- NIH RePORTER
- FDA
- DailyMed
- European Medicines Agency

## Local development

Set `NCBI_EMAIL` to a contact address before refreshing PubMed data.

```bash
npm install
npm run data:refresh
npm run data:check
npm run dev
```

## Checks

```bash
npm run data:check
npm test
npm run typecheck
npm run build
```

## Deployment

GitHub Actions refreshes and validates the data each Monday at 07:17 US Eastern time. Cloudflare Pages deploys accepted commits from `main`. The refresh workflow reads its NCBI contact address from the `NCBI_EMAIL` repository secret.

The frontend is React, TypeScript, Tailwind CSS, and Vite. The data pipeline uses Python's standard library.

Changes go through `feature/cleanup-and-upgrades` → `develop` → `main`, using pull requests. `main` is the production branch; feature and develop changes are reviewed and tested before promotion.

## License and attribution

The MIT license covers this project's code and documentation; it does not grant rights to third-party source records or linked material. This is an independent project, not affiliated with or endorsed by any company, organization or the listed data providers. See [NCBI's disclaimer and copyright guidance](https://www.ncbi.nlm.nih.gov/home/about/policies/) for PubMed content.

## Clinical intelligence layer (feature branch)

Existing pages include a reviewed US relapsed/refractory myeloma pilot. The
clinical review date is separate from the weekly public-source snapshot.
The Monday GitHub Actions refresh continues to retrieve, validate and publish
the same JSON datasets; newer dated FDA notices appear as awaiting review in
Overview. The refresh does not silently create clinical assertions. A curator
must update the version-controlled `src/data/clinical-intelligence.ts` facts,
review date and source links. Do not equate study eligibility and approved
indications, registry primary-completion dates and readout dates, or trial
outcomes and comparative rankings.

All clinical asset IDs and NCT IDs are stable; a missing record from a later
registry query falls back to its original source rather than blocking the
weekly refresh. Source/clinical review dates are independent. Matrix blanks
mean unreviewed, not absence of evidence. The pilot is not individualized
treatment guidance.

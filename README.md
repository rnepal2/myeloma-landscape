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

Use Node 22 and Python 3.12 to match Actions. The committed snapshot supports local development and all checks offline after installing dependencies.

```bash
npm ci
npm run data:check
npm run dev
```

## Checks

```bash
npm run data:check
npm run lint
npm test
npm run typecheck
npm run build
```

## Deployment

GitHub Actions refreshes and validates the data each Monday at 07:17 US Eastern time. Cloudflare Pages deploys accepted commits from `main`. The refresh workflow reads its NCBI contact address from the `NCBI_EMAIL` repository secret.

The frontend is React, TypeScript, Tailwind CSS, and Vite. The data pipeline uses Python's standard library.

Review feature changes before promotion to `main`. For a local production preview, run `npm run build` and then `npm run preview -- --host 127.0.0.1 --port 4186`.

## Clinical intelligence

Overview compares accepted snapshots. Follow a signal to the Pipeline matrix, registry entry in Trials, population and endpoint in Evidence, or US indication and obligations in Regulatory. Methodology shows the source dates, clinical review date and any extraction exceptions.

To fetch fresh records, supply a contact address via the private environment variable `NCBI_EMAIL` and run `npm run data:refresh`. This replaces the local comparison baseline on success. Use a separate worktree for experiments. No contact address is needed to browse or build.

See the [source contracts, verification examples and recovery guide](docs/intelligence.md). This research tool provides no individual treatment guidance. Cross-trial response rates cannot establish comparative efficacy.

## License and attribution

The MIT license covers this project's code and documentation; it does not grant rights to third-party source records or linked material. This is an independent project, not affiliated with or endorsed by any company, organization or the listed data providers. See [NCBI's disclaimer and copyright guidance](https://www.ncbi.nlm.nih.gov/home/about/policies/) for PubMed content.

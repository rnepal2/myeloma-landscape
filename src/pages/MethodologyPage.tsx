import { shortDate, snapshotDate } from "../lib/format";
import { reviewedAsOf } from "../data/clinical-intelligence";
import {
  Database,
  ExternalLink,
  GitCompareArrows,
  RefreshCw,
  ShieldCheck,
  Target,
} from "lucide-react";
import { PageIntro } from "../components/ui/PageIntro";
import { useAppData } from "../context/AppDataContext";

const sources = [
  {
    name: "ClinicalTrials.gov",
    href: "https://clinicaltrials.gov/data-api/api",
    use: "Studies, sponsors, interventions, phases, statuses, dates, results flags, and registered locations",
    scope:
      "API v2 condition query for “Multiple Myeloma”; headline active counts are limited to interventional studies in four documented active statuses.",
  },
  {
    name: "PubMed",
    href: "https://pubmed.ncbi.nlm.nih.gov/",
    use: "Annual literature counts, target-linked query counts, and a browsable recent citation sample",
    scope:
      "Annual and recent-stream queries require the disease phrase in the citation title. Target counts use reviewed target and therapy terms in titles or abstracts over a three-year window.",
  },
  {
    name: "NIH RePORTER",
    href: "https://reporter.nih.gov/",
    use: "Project records, organizations, investigators, fiscal years, and award amounts",
    scope:
      "Projects require multiple myeloma in the project title and cover the current and two prior fiscal years.",
  },
  {
    name: "FDA",
    href: "https://www.fda.gov/drugs/resources-information-approved-drugs/oncology-cancerhematologic-malignancies-approval-notifications",
    use: "Oncology approval notifications and current oncology shortage records",
    scope:
      "Approval rows require a multiple-myeloma phrase. Shortages are current oncology records matched to reviewed therapy aliases and remain presentation-specific.",
  },
  {
    name: "DailyMed",
    href: "https://dailymed.nlm.nih.gov/dailymed/",
    use: "Structured Product Label versions for a reviewed therapy list",
    scope:
      "Records are retrieved by reviewed drug name and deduplicated by DailyMed set ID. The current label at DailyMed remains authoritative.",
  },
  {
    name: "European Medicines Agency",
    href: "https://www.ema.europa.eu/en/medicines",
    use: "Centrally managed medicine status, indication text, and record updates",
    scope:
      "Records require multiple myeloma in the therapeutic indication or plasma cell myeloma in the therapeutic-area field.",
  },
] as const;

export function MethodologyPage() {
  const {
    summary,
    evidence,
    sources: manifest,
    intelligence: i,
  } = useAppData();
  const principles = [
    [
      Database,
      "Retrieved records",
      "Source fields and source URLs are retained in the generated datasets. Counts are scoped to the queries and filters documented on this page.",
    ],
    [
      Target,
      "Reviewed classification",
      "A version-controlled ontology connects known intervention aliases to canonical assets, target families, and modalities. Unmatched terms remain unclassified.",
    ],
    [
      GitCompareArrows,
      "Derived measures",
      "Study counts use distinct registry IDs. Target groups can overlap when a study includes several therapies, including background treatments and comparators.",
    ],
    [
      ShieldCheck,
      "Refresh checks",
      "Each weekly run retrieves every source and checks identifiers, references and key calculations. Core retrieval or validation failure blocks publication. Individual study, label and FDA document exceptions retain prior extracts and appear here.",
    ],
  ] as const;

  return (
    <section className="mx-auto max-w-[1040px] px-6 py-8 sm:py-12">
      <PageIntro
        compact
        title="Sources, definitions and limitations"
        copy="What the site includes, how records are grouped, and where coverage is limited."
      />

      <section className="mb-8 rounded-lg border border-white/10 p-5">
        <h2 className="text-xl font-semibold">Refresh and verification</h2>
        <div className="my-4 grid gap-4 text-xs sm:grid-cols-3">
          {[
            ["Core feeds", snapshotDate(manifest.generatedAt)],
            ["Intelligence comparison", snapshotDate(i.generatedAt)],
            ["Clinical review", shortDate(reviewedAsOf)],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-[#9ba3aa]">{label}</p>
              <strong className="mt-1 block text-base">{value}</strong>
            </div>
          ))}
        </div>
        <p className="text-sm leading-6 text-[#9ba3aa]">
          The brief compares accepted snapshots. It includes FDA decisions and
          changed requirements, phase 3 activity, major phase 2 stops, results
          and newly indexed trial reports. Dates refer to the source event or
          revision. A newly indexed record can describe an older study.
        </p>
        <details className="mt-3 text-xs leading-6">
          <summary className="cursor-pointer font-bold text-[#91a0ff]">
            Source checks · {i.issues.length} exceptions
          </summary>
          {manifest.sources.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap justify-between border-t border-white/10 py-1"
            >
              <span>{s.name}</span>
              <span>
                {s.status} ·{" "}
                {s.lastSuccessAt ? snapshotDate(s.lastSuccessAt) : "Unknown"}
              </span>
            </div>
          ))}
          {i.issues.map((issue) => (
            <div key={issue.id} className="text-[#e5bc75]">
              <a href={issue.source} className="underline">
                {issue.id}
              </a>{" "}
              · {issue.status} ·{" "}
              {issue.retained
                ? "previous extract retained"
                : "no accepted extract"}
            </div>
          ))}
          <p>
            {i.studies.length} study extracts · {i.queued} candidates awaiting
            retrieval. The weekly budget prioritizes newly posted results and
            selected phase 3 records.
          </p>
        </details>
        <details className="mt-3 text-xs leading-6">
          <summary className="cursor-pointer font-bold text-[#91a0ff]">
            How to read treatment lines and outcomes
          </summary>
          <p>
            The matrix covers selected relapsed or refractory settings from
            second line onward. FDA indications use reviewed prior-line
            requirements. Phase 3 cells use reviewed criteria or explicit
            prior-line wording and experimental arms from selected randomized
            studies. Blank cells mean unclassified. A study can include an
            approved regimen, comparator or background therapy.
          </p>
          <p>
            Posted endpoints retain registry groups and assessment windows. The
            reviewed FDA and publication analyses may use different populations.
            Do not compare response rates across single-arm trials. Label
            updates, projected requirement dates and registry revisions do not
            establish new approvals, completed obligations or treatment benefit.
          </p>
          <a
            href="https://www.fda.gov/drugs/resources-information-approved-drugs/ongoing-cancer-accelerated-approvals"
            className="text-[#91a0ff]"
          >
            FDA ongoing accelerated approvals
          </a>
        </details>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {principles.map(([Icon, title, copy]) => (
          <article
            className="rounded-lg border border-[#dbe5e1] bg-white p-6"
            key={title}
          >
            <Icon className="text-[#158c77]" size={22} />
            <h2 className="mt-5 text-sm font-bold text-[#0b292f]">{title}</h2>
            <p className="mt-2 text-xs leading-6 text-[#65797b]">{copy}</p>
          </article>
        ))}
      </div>

      <section className="mt-14">
        <h2 className="m-0 [font-family:Newsreader] text-[32px] font-medium text-[#0b292f]">
          Public systems and retrieval scope
        </h2>
        <div className="mt-5 overflow-hidden rounded-lg border border-[#dbe5e1] bg-white">
          {sources.map((source) => (
            <article
              className="grid gap-3 border-t border-[#e3eae6] p-5 first:border-t-0 md:grid-cols-[190px_1fr]"
              key={source.name}
            >
              <a
                className="inline-flex items-center gap-1.5 self-start text-xs font-bold text-[#158c77] no-underline hover:text-[#0b292f]"
                href={source.href}
                rel="noreferrer"
                target="_blank"
              >
                {source.name}
                <ExternalLink size={12} />
              </a>
              <div>
                <p className="text-xs font-semibold leading-5 text-[#0b292f]">
                  {source.use}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-[#718587]">
                  {source.scope}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
        <div>
          <h2 className="[font-family:Newsreader] text-[30px] font-medium text-[#0b292f]">
            Snapshot details
          </h2>
          <dl className="mt-4 overflow-hidden rounded-lg border border-[#dbe5e1] bg-white">
            {[
              ["Disease query", summary.methodology.query],
              ["Trial scope", summary.methodology.scope],
              ["PubMed target window", evidence.targetCountWindow],
              ["Dataset version", summary.datasetVersion],
              [
                "Source retrieval",
                new Date(summary.sourceRetrievedAt).toLocaleString("en-US", {
                  timeZone: "America/New_York",
                  timeZoneName: "short",
                }),
              ],
              ["Refresh schedule", "Weekly on Monday at 07:17 US Eastern time"],
            ].map(([label, value]) => (
              <div
                className="grid gap-2 border-t border-[#e3eae6] p-4 first:border-t-0 sm:grid-cols-[170px_1fr]"
                key={label}
              >
                <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#7e8f91]">
                  {label}
                </dt>
                <dd className="text-xs font-semibold leading-5 text-[#0b292f]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="[font-family:Newsreader] text-[30px] font-medium text-[#0b292f]">
            Important interpretation limits
          </h2>
          <ul className="mt-4 space-y-3 rounded-lg border border-[#dbe5e1] bg-white p-5 text-xs leading-6 text-[#65797b]">
            <li>
              Registry dates, statuses, enrollment, sponsor, and location fields
              are submitted and revised by study record owners.
            </li>
            <li>
              PubMed target counts can overlap because one record may match more
              than one reviewed target or therapy query.
            </li>
            <li>
              Each intervention currently has one target label. Multi-target
              agents, unresolved names and dose variants may be incompletely
              represented. Unqueried literature targets are marked separately
              from zero matches.
            </li>
            <li>
              NIH amounts reflect application records returned by RePORTER and
              can change during the current fiscal year.
            </li>
            <li>
              DailyMed, EMA, and FDA shortage matches are constrained by
              reviewed therapy terms and should not be generalized beyond the
              linked source record.
            </li>
          </ul>
        </div>
      </section>

      <div className="mt-8 flex gap-4 rounded-lg bg-[#102e33] p-6 text-white">
        <RefreshCw className="mt-0.5 shrink-0 text-[#8fe3c5]" size={23} />
        <div>
          <h2 className="text-sm font-bold">Appropriate use</h2>
          <p className="mt-1 text-xs leading-6 text-[#adc2c2]">
            This application is a public-data landscape reference. It is not
            medical advice, clinical decision support, regulatory advice,
            market-share reporting, investment advice, or a validated commercial
            intelligence product. Source records may be incomplete, delayed, or
            revised by their publishers. The header date is the oldest
            successful source retrieval in the published snapshot. New snapshots
            require successful retrieval from the seven core feeds. Therapy
            entities may include unresolved registry names and regimen strings;
            they are not a count of distinct development programs. A highest
            study phase does not establish a medicine's approval status.
          </p>
        </div>
      </div>
    </section>
  );
}

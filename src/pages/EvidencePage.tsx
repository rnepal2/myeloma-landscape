import { Link, useSearchParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ClinicalResults } from "../components/intelligence/ClinicalIntelligence";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { Badge } from "../components/ui/Badge";
import { MetricCard } from "../components/ui/MetricCard";
import { PageIntro } from "../components/ui/PageIntro";
import { Pagination } from "../components/ui/Pagination";
import { SearchBox } from "../components/ui/SearchBox";
import { SectionHeading } from "../components/ui/SectionHeading";
import { SourceNote } from "../components/ui/SourceNote";
import { useAppData } from "../context/AppDataContext";
import { shortDate } from "../lib/format";

export function EvidencePage() {
  const { evidence } = useAppData();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "literature" ? "literature" : "results";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [grantPage, setGrantPage] = useState(1);
  const [grantQuery, setGrantQuery] = useState("");
  const pageSize = 8;
  const grantPageSize = 4;
  const filtered = evidence.publications.filter((publication) =>
    `${publication.pmid} ${publication.doi ?? ""} ${publication.ncts?.join(" ") ?? ""} ${publication.title} ${publication.journal} ${publication.authors.join(" ")} ${publication.linkedAssets.join(" ")} ${publication.linkedTargets.join(" ")}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const publicationItems = filtered.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  const filteredGrants = evidence.grants.filter((grant) =>
    `${grant.title} ${grant.organization} ${grant.principalInvestigators.join(" ")}`
      .toLowerCase()
      .includes(grantQuery.toLowerCase()),
  );
  const grantItems = filteredGrants.slice(
    (grantPage - 1) * grantPageSize,
    grantPage * grantPageSize,
  );
  const lastComplete = evidence.countsByYear.at(-2);
  const prior = evidence.countsByYear.at(-3);
  const growth =
    lastComplete && prior
      ? Math.round((lastComplete.value / prior.value - 1) * 100)
      : 0;
  const currentFunding = evidence.grantAwardsByYear.at(-1)?.value ?? 0;
  const fundingYear = evidence.grantAwardsByYear.at(-1)?.name;
  const fundingRecords = evidence.grants.filter(
    (grant) => String(grant.fiscalYear) === fundingYear,
  ).length;
  useEffect(() => setPage(1), [query]);
  useEffect(() => setGrantPage(1), [grantQuery]);

  return (
    <section className="mx-auto max-w-[1200px] px-6 py-8 sm:py-12">
      <PageIntro
        compact
        title="Clinical evidence and research"
        copy="Explore trial outcomes by analysis population, study design and source."
      />
      <SegmentedControl
        value={view}
        onChange={(v) => setParams({ view: v })}
        label="Evidence views"
        options={[
          { value: "results", label: "Clinical results" },
          { value: "literature", label: "Literature & funding" },
        ]}
      />
      {view === "results" ? (
        <ClinicalResults />
      ) : (
        <>
          <div className="mb-5 grid overflow-hidden rounded-lg border border-[#dbe5e1] shadow-sm sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Indexed publication corpus"
              value={evidence.totalCount.toLocaleString()}
              note="Multiple myeloma in the citation title"
            />
            <MetricCard
              label="Latest complete year"
              value={lastComplete?.value.toLocaleString() ?? "—"}
              note={`${growth >= 0 ? "+" : ""}${growth}% versus the prior year`}
            />
            <MetricCard
              label="NIH funding records"
              value={evidence.grantCount}
              note="Disease-title matches across three fiscal years"
            />
            <MetricCard
              label={`FY${fundingYear} retrieved awards`}
              value={
                fundingRecords
                  ? `$${(currentFunding / 1_000_000).toFixed(1)}M`
                  : "No records"
              }
              note={
                fundingRecords
                  ? "Retrieved title-matched award records"
                  : "No matching records returned for this FY"
              }
            />
          </div>
          <div className="mb-16 grid gap-4 lg:grid-cols-[1.25fr_.8fr]">
            <article className="rounded-lg border border-[#dbe5e1] bg-white p-6">
              <h2 className="text-[15px] font-bold text-[#0b292f]">
                Publication volume
              </h2>
              <p className="mt-1 text-xs text-[#65797b]">
                Annual PubMed title matches. The current calendar year is
                incomplete.
              </p>
              <div className="mt-5 h-72">
                <ResponsiveContainer>
                  <BarChart data={evidence.countsByYear}>
                    <CartesianGrid
                      stroke="#2a3036"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      axisLine={false}
                      dataKey="name"
                      tick={{ fill: "#9ba3aa", fontSize: 11 }}
                      tickLine={false}
                    />
                    <YAxis
                      axisLine={false}
                      tick={{ fill: "#9ba3aa", fontSize: 11 }}
                      tickLine={false}
                    />
                    <Tooltip cursor={{ fill: "#191e23" }} />
                    <Bar dataKey="value" fill="#788aff" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
            <article className="rounded-lg border border-[#dbe5e1] bg-white p-6">
              <h2 className="text-[15px] font-bold text-[#0b292f]">
                Target-linked PubMed records
              </h2>
              <p className="mt-1 text-xs text-[#65797b]">
                Reviewed target and therapy terms in titles or abstracts,{" "}
                {evidence.targetCountWindow}.
              </p>
              <div className="mt-5 space-y-3">
                {evidence.targetMomentum.slice(0, 7).map((item, index) => (
                  <div
                    className="grid grid-cols-[20px_95px_1fr_25px] items-center gap-2 text-[11px]"
                    key={item.name}
                  >
                    <span className="text-[#8a999a]">{index + 1}</span>
                    <strong>{item.name}</strong>
                    <i className="h-1.5 overflow-hidden rounded-full bg-[#e8eeeb]">
                      <b
                        className="block h-full rounded-full bg-[#178c77]"
                        style={{
                          width: `${(item.value / Math.max(1, evidence.targetMomentum[0].value)) * 100}%`,
                        }}
                      />
                    </i>
                    <em className="text-right not-italic text-[#65797b]">
                      {item.value}
                    </em>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <SectionHeading
            title="NIH-funded multiple myeloma projects"
            copy={`Title-matched project records for FY${evidence.grantAwardsByYear[0]?.name}–FY${fundingYear}. Amounts are the award values returned per application; the current fiscal year is incomplete.`}
          />
          <div className="mb-4 max-w-2xl">
            <SearchBox
              value={grantQuery}
              onChange={setGrantQuery}
              placeholder="Search project, organization, or investigator"
            />
          </div>
          <div className="overflow-hidden rounded-lg border border-[#dbe5e1] bg-white">
            {grantItems.map((grant) => (
              <article
                className="grid gap-4 border-t border-[#e3eae6] p-5 first:border-t-0 sm:grid-cols-[120px_1fr_28px]"
                key={grant.id}
              >
                <div>
                  <strong className="block [font-family:Newsreader] text-[22px] font-medium text-[#158c77]">
                    ${grant.awardAmount.toLocaleString()}
                  </strong>
                  <span className="text-[10px] text-[#718587]">
                    FY {grant.fiscalYear}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#718587]">
                    {grant.organization} · {grant.projectNumber}
                  </span>
                  <h3 className="mt-1 text-sm font-bold leading-5 text-[#0b292f]">
                    {grant.title}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#65797b]">
                    {grant.principalInvestigators.slice(0, 3).join(", ")}
                  </p>
                </div>
                <a
                  className="text-[#158c77]"
                  href={grant.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${grant.title} in NIH RePORTER`}
                >
                  <ExternalLink size={17} />
                </a>
              </article>
            ))}
          </div>
          <Pagination
            page={grantPage}
            total={filteredGrants.length}
            pageSize={grantPageSize}
            onPage={setGrantPage}
            label="funding records"
          />

          <SectionHeading
            title="Browse recent PubMed records"
            copy="Search the 200 retrieved citations by title, journal, author or mapped therapy. Publication dates can reflect a future journal issue and do not necessarily indicate when a record was added to PubMed."
          />
          <div className="mb-3 max-w-2xl">
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder="Search publications, journals, assets, or targets"
            />
          </div>
          <div className="overflow-hidden rounded-lg border border-[#dbe5e1] bg-white">
            {publicationItems.map((publication) => (
              <article
                className="grid gap-4 border-t border-[#e3eae6] p-5 first:border-t-0 sm:grid-cols-[105px_1fr_28px]"
                key={publication.pmid}
              >
                <div className="text-[11px] font-bold text-[#158c77]">
                  {shortDate(publication.published ?? publication.date)}
                </div>
                <div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#798b8d]">
                    <span>{publication.journal}</span>
                    <span>PMID {publication.pmid}</span>
                    {publication.ncts?.map((nct) => (
                      <Link
                        key={nct}
                        className="text-[#91a0ff]"
                        to={"/trials?status=ALL&study=" + nct}
                      >
                        {nct}
                      </Link>
                    ))}
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold leading-5 text-[#0b292f]">
                    {publication.title}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#65797b]">
                    {publication.authors.join(", ")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {publication.linkedAssets.slice(0, 3).map((asset) => (
                      <Badge key={asset} tone="blue">
                        {asset}
                      </Badge>
                    ))}
                    {publication.linkedTargets.slice(0, 3).map((target) => (
                      <Badge key={target} tone="teal">
                        {target}
                      </Badge>
                    ))}
                  </div>
                </div>
                <a
                  className="text-[#158c77]"
                  href={publication.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${publication.title} in PubMed`}
                >
                  <ExternalLink size={17} />
                </a>
              </article>
            ))}
          </div>
          <Pagination
            page={page}
            total={filtered.length}
            pageSize={pageSize}
            onPage={setPage}
            label="citations"
          />
          <SourceNote>{evidence.methodology}</SourceNote>
        </>
      )}
    </section>
  );
}

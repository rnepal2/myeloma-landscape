import { ExternalLink, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RegulatoryIntelligence } from "../components/intelligence/ClinicalIntelligence";
import { Badge } from "../components/ui/Badge";
import { PageIntro } from "../components/ui/PageIntro";
import { Pagination } from "../components/ui/Pagination";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { SourceNote } from "../components/ui/SourceNote";
import { useAppData } from "../context/AppDataContext";
import { shortDate } from "../lib/format";

type Tab = "indications" | "fda" | "labels" | "europe" | "supply";

export function RegulatoryPage() {
  const { regulatory: events, market, records } = useAppData();
  const [params, setParams] = useSearchParams();
  const tab = (
    ["indications", "fda", "labels", "europe", "supply"].includes(
      params.get("view") ?? "",
    )
      ? params.get("view")
      : "indications"
  ) as Tab;
  const setTab = (value: Tab) => {
    const p = new URLSearchParams(params);
    p.set("view", value);
    setParams(p);
  };
  const [page, setPage] = useState(1);
  const pageSize = tab === "fda" ? 4 : 6;
  const unavailable = market.shortages.filter((item) =>
    item.availability.toLowerCase().includes("unavailable"),
  ).length;
  const authorised = market.emaMedicines.filter(
    (item) => item.status === "Authorised",
  ).length;
  const total =
    tab === "fda"
      ? events.length
      : tab === "labels"
        ? market.dailyMedLabels.length
        : tab === "europe"
          ? market.emaMedicines.length
          : market.shortages.length;
  const start = (page - 1) * pageSize;
  useEffect(() => setPage(1), [tab]);

  return (
    <section className="mx-auto max-w-[1200px] px-6 py-8 sm:py-12">
      <PageIntro
        compact
        title="Regulatory decisions and labels"
        copy="Track reviewed indications and FDA obligations alongside source notifications, labels, Europe and supply."
      />
      <div className="mb-6 grid grid-cols-2 overflow-hidden rounded-lg border border-[#dbe5e1] bg-white sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["FDA notices", events.length, "Retrieved source snapshot"],
          [
            "Label documents",
            market.dailyMedLabels.length,
            "Retrieved DailyMed versions",
          ],
          ["EMA authorised", authorised, "Myeloma-indicated records"],
          [
            "Unavailable presentations",
            unavailable,
            "Current FDA shortage entries",
          ],
        ].map(([label, value, note]) => (
          <article
            className="border-b border-r border-[#dbe5e1] p-3 sm:p-5 last:border-r-0 sm:[&:nth-child(3)]:border-b-0 sm:[&:nth-child(4)]:border-b-0 lg:border-b-0"
            key={label}
          >
            <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#718587]">
              {label}
            </span>
            <strong className="my-2 block [font-family:Newsreader] text-[32px] font-medium leading-none text-[#0b292f]">
              {value}
            </strong>
            <p className="text-[11px] text-[#65797b]">{note}</p>
          </article>
        ))}
      </div>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        label="Regulatory source views"
        options={[
          { value: "indications", label: "Indications" },
          { value: "fda", label: "FDA notices" },
          { value: "labels", label: "US labels" },
          { value: "europe", label: "Europe" },
          { value: "supply", label: "Shortages" },
        ]}
      />

      {tab === "indications" && <RegulatoryIntelligence />}
      {tab === "fda" && (
        <>
          <div className="mb-4 flex items-center gap-4 rounded-lg border border-[#bfe5d7] bg-[#e2f6ee] p-5 text-[#158c77]">
            <ShieldCheck size={26} />
            <div>
              <strong className="block text-[13px] text-[#0b292f]">
                Indication and regimen actions
              </strong>
              <span className="text-[11px] text-[#637b78]">
                Selected FDA oncology notifications; FDA does not announce every
                approval or label update here.
              </span>
            </div>
          </div>
          <div>
            {events.slice(start, start + pageSize).map((event, index, rows) => (
              <article
                className="grid grid-cols-1 gap-3 sm:grid-cols-[35px_110px_1fr]"
                key={event.id}
              >
                <div className="relative hidden sm:flex justify-center">
                  <i className="relative z-10 mt-6 size-3 rounded-full border-[3px] border-[#d9f1e8] bg-[#158c77]" />
                  {index < rows.length - 1 && (
                    <span className="absolute bottom-[-20px] top-7 w-px bg-[#bed6ce]" />
                  )}
                </div>
                <div className="pt-5 text-[11px] font-bold text-[#65797b]">
                  {shortDate(event.date)}
                </div>
                <div className="mb-4 rounded-lg border border-[#dbe5e1] bg-white p-5">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge
                      tone={
                        event.eventType.includes("Accelerated")
                          ? "amber"
                          : "teal"
                      }
                    >
                      {event.eventType}
                    </Badge>
                    <Badge>{event.target}</Badge>
                  </div>
                  <h2 className="mt-3 [font-family:Newsreader] text-2xl font-medium leading-7 text-[#0b292f]">
                    {event.title}
                  </h2>
                  <p className="mt-2 text-xs leading-5 text-[#65797b]">
                    {event.detail}
                  </p>
                  <div className="mt-4 flex justify-between gap-4 border-t border-[#dbe5e1] pt-3 text-[11px]">
                    <strong>{event.asset}</strong>
                    <a
                      className="inline-flex items-center gap-1 font-bold text-[#158c77] no-underline"
                      href={event.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      FDA source
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {tab !== "fda" && tab !== "indications" && <ContextHeader tab={tab} />}
      {tab === "labels" && (
        <ContextList>
          {market.dailyMedLabels.slice(start, start + pageSize).map((label) => (
            <ContextRow
              key={label.setId}
              meta={
                <>
                  <Badge tone="blue">Version {label.version}</Badge>
                  <span>{shortDate(label.publishedDate)}</span>
                </>
              }
              title={label.asset}
              detail={
                <>
                  {label.title}
                  {records.labels[label.setId] && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[#91a0ff]">
                        Indications and usage · v
                        {records.labels[label.setId].version}{" "}
                        {records.labels[label.setId].stale &&
                          " · retained version"}
                      </summary>
                      <div className="mt-2">
                        {records.labels[label.setId].text}
                      </div>
                    </details>
                  )}
                </>
              }
              href={label.sourceUrl}
              linkLabel="Open label"
            />
          ))}
        </ContextList>
      )}
      {tab === "europe" && (
        <ContextList>
          {market.emaMedicines
            .slice(start, start + pageSize)
            .map((medicine, index) => (
              <ContextRow
                key={`${medicine.sourceUrl}-${index}`}
                meta={
                  <>
                    <Badge
                      tone={medicine.status === "Authorised" ? "teal" : "amber"}
                    >
                      {medicine.status}
                    </Badge>
                    <span>{shortDate(medicine.lastUpdated)}</span>
                  </>
                }
                title={medicine.name}
                detail={`${medicine.activeSubstance}${medicine.holder ? ` · ${medicine.holder}` : ""}`}
                href={medicine.sourceUrl}
                linkLabel="EMA record"
                badges={
                  <>
                    {medicine.orphan && <Badge>Orphan</Badge>}
                    {medicine.conditional && <Badge>Conditional</Badge>}
                    {medicine.advancedTherapy && (
                      <Badge>Advanced therapy</Badge>
                    )}
                  </>
                }
              />
            ))}
        </ContextList>
      )}
      {tab === "supply" && (
        <ContextList>
          {market.shortages
            .slice(start, start + pageSize)
            .map((item, index) => (
              <ContextRow
                key={`${item.asset}-${item.company}-${index}`}
                meta={
                  <>
                    <Badge
                      tone={
                        item.availability.toLowerCase().includes("unavailable")
                          ? "red"
                          : item.availability.toLowerCase().includes("limited")
                            ? "amber"
                            : "teal"
                      }
                    >
                      {item.availability}
                    </Badge>
                    <span>{shortDate(item.updatedDate)}</span>
                  </>
                }
                title={item.asset}
                detail={item.presentation || item.genericName}
                subdetail={`${item.company}${item.reason ? ` · ${item.reason}` : ""}`}
                href={item.sourceUrl}
                linkLabel="FDA shortage record"
              />
            ))}
        </ContextList>
      )}
      {tab !== "indications" && (
        <Pagination
          page={page}
          total={total}
          pageSize={pageSize}
          onPage={setPage}
          label={
            tab === "fda"
              ? "milestones"
              : tab === "labels"
                ? "labels"
                : tab === "europe"
                  ? "EMA records"
                  : "shortage records"
          }
        />
      )}
      <SourceNote>{market.methodology}</SourceNote>
    </section>
  );
}

function ContextHeader({ tab }: { tab: Exclude<Tab, "fda" | "indications"> }) {
  const content = {
    labels: [
      "Recent Structured Product Label versions for reviewed therapies",
      "Records are ordered by published update date; the current linked label remains authoritative.",
      "DailyMed",
    ],
    europe: [
      "Centralised medicine status and record updates",
      "Records include authorised, withdrawn, lapsed, and expired EMA medicine entries within the documented scope.",
      "EMA",
    ],
    supply: [
      "Current shortage records matched to reviewed therapies",
      "Availability is presentation- and manufacturer-specific and must not be generalized to an entire active ingredient.",
      "FDA daily",
    ],
  }[tab];
  return (
    <div className="flex flex-col justify-between gap-4 rounded-t-lg bg-[#102e33] p-6 text-white sm:flex-row">
      <div>
        <h2 className="m-0 [font-family:Newsreader] text-[26px] font-medium">
          {content[0]}
        </h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-[#afc2c2]">
          {content[1]}
        </p>
      </div>
      <span className="self-start rounded-full border border-[#8fe3c5]/30 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#8fe3c5]">
        {content[2]}
      </span>
    </div>
  );
}

function ContextList({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-b-lg border border-t-0 border-[#dbe5e1] bg-white">
      {children}
    </div>
  );
}
function ContextRow({
  meta,
  title,
  detail,
  subdetail,
  href,
  linkLabel,
  badges,
}: {
  meta: React.ReactNode;
  title: string;
  detail: React.ReactNode;
  subdetail?: string;
  href: string;
  linkLabel: string;
  badges?: React.ReactNode;
}) {
  return (
    <article className="grid gap-4 border-t border-[#e3eae6] p-5 first:border-t-0 sm:grid-cols-[145px_1fr_125px] sm:items-center">
      <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#718587] sm:flex-col sm:items-start">
        {meta}
      </div>
      <div>
        <h3 className="text-sm font-bold text-[#0b292f]">{title}</h3>
        <div className="mt-1 text-xs leading-5 text-[#65797b]">{detail}</div>
        {subdetail && (
          <small className="mt-1 block text-[10px] text-[#879697]">
            {subdetail}
          </small>
        )}
        {badges && <div className="mt-2 flex flex-wrap gap-1.5">{badges}</div>}
      </div>
      <a
        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#158c77] no-underline sm:justify-self-end"
        href={href}
        target="_blank"
        rel="noreferrer"
      >
        {linkLabel}
        <ExternalLink size={13} />
      </a>
    </article>
  );
}

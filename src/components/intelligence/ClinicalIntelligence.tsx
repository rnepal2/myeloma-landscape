import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, ExternalLink, X } from "lucide-react";
import { Badge } from "../ui/Badge";
import { useAppData } from "../../context/AppDataContext";
import { shortDate, prettyEnum, snapshotDate } from "../../lib/format";
import {
  clinicalAssets,
  indications,
  clinicalStudies,
  signals,
  latestSignals,
  reviewedAsOf,
  briefWeekStart,
  getAsset,
  lineMatches,
  registryLink,
  pendingFDA,
  type Signal,
  type Status,
  type ClinicalStudy,
} from "../../data/clinical-intelligence";
const panel = "rounded-lg border border-[#2a3036] bg-[#111418]";
const muted = "text-xs leading-5 text-[#9ba3aa]";
const link =
  "inline-flex items-center gap-1 text-xs font-semibold text-[#91a0ff] hover:underline";
export const profileUrl = (id: string) =>
  "/pipeline?view=landscape&profile=" + encodeURIComponent(id);
const studyUrl = (nct: string) => "/trials?status=ALL&study=" + nct;
function Source({
  href,
  children = "Source",
}: {
  href: string;
  children?: React.ReactNode;
}) {
  return (
    <a className={link} href={href} target="_blank" rel="noreferrer">
      {children}
      <ExternalLink size={12} />
    </a>
  );
}
function Stamp() {
  return (
    <span className="text-[11px] text-[#9ba3aa]">
      Clinical review · {shortDate(reviewedAsOf)} · selected US RRMM
    </span>
  );
}
function StatusChip({
  status,
  compact = false,
}: {
  status: Status;
  compact?: boolean;
}) {
  const css =
    status === "Approved"
      ? "bg-[#20372a] text-[#a7dda1]"
      : status === "Accelerated"
        ? "bg-[#362817] text-[#e5bc75]"
        : "bg-[#232a4a] text-[#aab7ff]";
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1.5 text-[10px] font-semibold whitespace-nowrap ${css}`}
    >
      {compact
        ? status === "Phase 3 study"
          ? "Phase 3"
          : status === "Accelerated"
            ? "Accel."
            : status
        : status}
    </span>
  );
}
function SignalRow({
  s,
  showAsset = true,
}: {
  s: Signal;
  showAsset?: boolean;
}) {
  return (
    <article className="border-t border-[#2a3036] py-3 first:border-t-0">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={s.upcoming ? "amber" : "blue"}>{s.kind}</Badge>
        <span className={muted}>{shortDate(s.date)}</span>
      </div>
      <h3 className="mt-2 text-sm font-semibold">{s.title}</h3>
      <p className={`mt-1 ${muted}`}>{s.detail}</p>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <Source href={s.source} />
        {s.nct && <Source href={registryLink(s.nct)}>{s.nct}</Source>}
        {showAsset && (
          <Link className={link} to={profileUrl(s.assetId)}>
            Asset <ArrowUpRight size={13} />
          </Link>
        )}
      </div>
    </article>
  );
}
function Heading({ title, copy }: { title: string; copy: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h2 className="text-2xl [font-family:Newsreader]">{title}</h2>
        <p className={muted}>{copy}</p>
      </div>
      <Stamp />
    </div>
  );
}
export function IntelligenceBrief() {
  const { regulatory, sources } = useAppData();
  const fdaSource = sources.sources.find((s) => s.id === "fda");
  const current = latestSignals.filter((s) => s.date >= briefWeekStart);
  const recent = latestSignals
    .filter((s) => s.date < briefWeekStart)
    .slice(0, 3);
  const pending = pendingFDA(regulatory);
  return (
    <section className="mt-8">
      <Heading
        title="Intelligence brief"
        copy="Key reviewed developments across the treatment landscape."
      />
      <div className="grid items-start gap-3 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${panel} p-4 sm:p-5`}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9bd67d]">
            Week of {shortDate(briefWeekStart)} · {current.length} reviewed
            development{current.length !== 1 ? "s" : ""}
          </p>
          {current.map((s) => (
            <SignalRow key={s.id} s={s} />
          ))}
          {!current.length && (
            <p className={muted}>No reviewed developments in this period.</p>
          )}
          <div className="border-t border-[#2a3036] pt-3">
            <p className="text-xs font-semibold">Latest FDA source snapshot</p>
            <p className={muted}>
              {fdaSource?.lastSuccessAt
                ? snapshotDate(fdaSource.lastSuccessAt)
                : "Not reported"}
              {fdaSource?.status === "fallback" ? " (retained source)" : ""} ·{" "}
              {pending.length
                ? pending.length + " newer dated notices awaiting review"
                : "No newer dated notices in retrieved feed"}
            </p>
            {pending.slice(0, 3).map((e) => (
              <div key={e.id} className="mt-2">
                <Badge tone="amber">Review pending</Badge>
                <p className="mt-1 text-xs">{e.title}</p>
                <Source href={e.sourceUrl}>{shortDate(e.date)} · FDA</Source>
              </div>
            ))}
            <Link className={`mt-2 ${link}`} to="/regulatory?view=fda">
              All retrieved FDA notices <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
        <div className={`${panel} p-4 sm:p-5`}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#91a0ff]">
            Earlier developments
          </p>
          {recent.map((s) => (
            <SignalRow key={s.id} s={s} />
          ))}
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[#9ba3aa]">
        Source feeds refresh weekly; clinical review is separate and selective.
      </p>
    </section>
  );
}
const all = { value: "all", label: "All" };
const opts = (xs: string[]) => [
  all,
  ...xs.map((x) => ({ value: x, label: x })),
];
function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="text-[11px] font-semibold text-[#9ba3aa]">
      {label}
      <select
        aria-label={label}
        className="mt-1 block w-full rounded-md border border-[#39414a] bg-[#15191e] px-3 py-2 text-sm text-[#f0f1ee]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function TreatmentLandscape() {
  const [params, setParams] = useSearchParams(),
    selected = getAsset(params.get("profile") ?? "");
  const profileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected)
      profileRef.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
  }, [selected]);
  const [target, setTarget] = useState("all"),
    [modality, setModality] = useState("all"),
    [prior, setPrior] = useState("all"),
    [len, setLen] = useState("all"),
    [status, setStatus] = useState("all");
  const filtered = indications.filter((i) => {
    const a = getAsset(i.assetId)!;
    return (
      (target === "all" || target === a.target) &&
      (modality === "all" || modality === a.modality) &&
      (prior === "all" || prior === i.priorCD38) &&
      (len === "all" || len === i.lenRefractory) &&
      (status === "all" || status === i.status)
    );
  });
  const rows = [...new Map(filtered.map((i) => [i.regimen, i])).values()];
  const selectAsset = (id: string) => {
    const p = new URLSearchParams(params);
    if (id) p.set("profile", id);
    else p.delete("profile");
    p.set("view", "landscape");
    setParams(p, { replace: true });
  };
  return (
    <section className="mb-12" aria-label="Treatment landscape">
      <Heading
        title="Treatment landscape"
        copy="Line of treatment × regimen. Filters describe source requirements, not patient eligibility."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Filter
          label="Target"
          value={target}
          onChange={setTarget}
          options={opts([...new Set(clinicalAssets.map((a) => a.target))])}
        />
        <Filter
          label="Modality"
          value={modality}
          onChange={setModality}
          options={opts([...new Set(clinicalAssets.map((a) => a.modality))])}
        />
        <Filter
          label="Prior anti-CD38"
          value={prior}
          onChange={setPrior}
          options={opts(["Required", "Not required"])}
        />
        <Filter
          label="Lenalidomide refractory"
          value={len}
          onChange={setLen}
          options={opts(["Required", "Not required"])}
        />
        <Filter
          label="Evidence status"
          value={status}
          onChange={setStatus}
          options={opts(["Approved", "Accelerated", "Phase 3 study"])}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusChip status="Approved" />
        <StatusChip status="Accelerated" />
        <StatusChip status="Phase 3 study" />
        <span className={muted}>— not reviewed · {rows.length} regimens</span>
      </div>
      <div className={`mt-3 overflow-x-auto ${panel}`}>
        <table className="w-full min-w-[600px] text-left text-xs">
          <thead className="bg-[#191e23] text-[#9ba3aa]">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 bg-[#191e23] p-3 w-[28%]"
              >
                Regimen / target
              </th>
              {[2, 3, 4, 5].map((n) => (
                <th scope="col" key={n} className="p-3 text-center">
                  {n === 5 ? "5L+" : n + "L"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const a = getAsset(r.assetId)!;
              return (
                <tr key={r.regimen} className="border-t border-[#2a3036]">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-[#111418] p-3"
                  >
                    <button
                      onClick={() => selectAsset(a.id)}
                      className="font-semibold text-[#91a0ff] text-left hover:underline"
                    >
                      {r.regimen}
                    </button>
                    <div className="mt-1 font-normal text-[#9ba3aa]">
                      {a.target} · {a.modality}
                    </div>
                  </th>
                  {[2, 3, 4, 5].map((n) => {
                    const matches = filtered.filter(
                      (i) => i.regimen === r.regimen && lineMatches(i, n),
                    );
                    return (
                      <td key={n} className="p-2 text-center">
                        {matches.length ? (
                          <button
                            aria-label={`${r.regimen} ${n === 5 ? "5L+" : n + "L"}: ${matches.map((i) => i.status).join(", ")}`}
                            onClick={() => selectAsset(a.id)}
                            className="flex w-full min-h-9 flex-wrap items-center justify-center gap-1 rounded-md hover:bg-white/5"
                          >
                            {[...new Set(matches.map((i) => i.status))].map(
                              (s) => (
                                <StatusChip key={s} status={s} compact />
                              ),
                            )}
                          </button>
                        ) : (
                          <span className="text-[#737d86]">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-6 text-center text-sm text-[#9ba3aa]">
            No reviewed indications match these filters.
          </p>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-5 text-[#9ba3aa]">
        2L = one prior line; 5L+ = four or more. “Not required” means not
        explicitly required, not absence of exposure or evidence for a subgroup.
        No frontline coverage in this pilot. Swipe horizontally on small
        screens.
      </p>
      {selected && (
        <div ref={profileRef} className="scroll-mt-24">
          <AssetProfile id={selected.id} onClose={() => selectAsset("")} />
        </div>
      )}
    </section>
  );
}
function StudyCard({
  s,
  showAsset = true,
}: {
  s: ClinicalStudy;
  showAsset?: boolean;
}) {
  const a = getAsset(s.assetId)!;
  return (
    <article className={`${panel} p-4`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={s.design === "Randomized" ? "teal" : "blue"}>
          {s.design}
        </Badge>
        <span className={muted}>
          {shortDate(s.date)} · {s.nct}
        </span>
      </div>
      <h3 className="mt-2 text-[15px] font-semibold">
        {s.name} <span className="text-[#9ba3aa] font-normal">· {a.brand}</span>
      </h3>
      <p className={`mt-1 ${muted}`}>
        {s.population}
        {s.comparator && ` Comparator: ${s.comparator}.`}
      </p>
      <div className="mt-3 divide-y divide-[#2a3036]">
        {s.results.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-x-3 py-2">
            <span className="text-xs text-[#9ba3aa]">{r.endpoint}</span>
            <strong className="text-sm">{r.value}</strong>
            <span className="col-span-2 text-[11px] text-[#9ba3aa]">
              {r.population}
              {r.interval && " · " + r.interval}
            </span>
          </div>
        ))}
      </div>
      {s.detail && <p className={`mt-2 ${muted}`}>{s.detail}</p>}
      <div className="mt-3 flex flex-wrap gap-4">
        <Source href={s.source}>Evidence source</Source>
        <Source href={registryLink(s.nct)}>Registry</Source>
        {showAsset && (
          <Link className={link} to={profileUrl(s.assetId)}>
            Asset <ArrowUpRight size={13} />
          </Link>
        )}
      </div>
    </article>
  );
}
function AssetProfile({ id, onClose }: { id: string; onClose: () => void }) {
  const a = getAsset(id)!;
  const { trials } = useAppData();
  const rows = indications.filter((i) => i.assetId === id),
    studies = clinicalStudies
      .filter((s) => s.assetId === id)
      .sort((a, b) => b.date.localeCompare(a.date)),
    timeline = signals
      .filter((s) => s.assetId === id)
      .sort((a, b) => a.date.localeCompare(b.date));
  const ids = [
    ...new Set([...rows.map((i) => i.nct), ...studies.map((s) => s.nct)]),
  ];
  return (
    <section
      className={`mt-5 ${panel} p-4 sm:p-6`}
      aria-label={a.brand + " asset profile"}
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <Badge tone="blue">
            {a.target} · {a.modality}
          </Badge>
          <h3 className="mt-2 text-3xl [font-family:Newsreader]">{a.brand}</h3>
          <p className={muted}>
            {a.name} · {a.sponsor}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close asset profile"
          className="rounded-md border border-[#39414a] p-2"
        >
          <X size={18} />
        </button>
      </header>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <h4 className="mb-2 text-sm font-semibold">
            Indication / development
          </h4>
          {rows.map((i) => (
            <div key={i.id} className="border-t border-[#2a3036] py-3">
              <StatusChip status={i.status} />
              <p className="mt-1 text-xs font-semibold">{i.regimen}</p>
              <p className={muted}>{i.population}</p>
              <div className="mt-2">
                <Source href={i.source} />
              </div>
            </div>
          ))}
          <h4 className="mt-4 text-sm font-semibold">Safety context</h4>
          <p className={`mt-1 ${muted}`}>
            {a.safety} <Source href={a.source}>FDA source</Source>
          </p>
          <h4 className="mb-3 mt-6 text-sm font-semibold">
            Reviewed clinical results
          </h4>
          <div className="grid gap-3">
            {studies.map((s) => (
              <StudyCard key={s.id} s={s} showAsset={false} />
            ))}
          </div>
        </div>
        <div>
          <h4 className="mb-2 text-sm font-semibold">Milestones</h4>
          {timeline.length ? (
            timeline.map((s) => (
              <SignalRow key={s.id} s={s} showAsset={false} />
            ))
          ) : (
            <p className={muted}>
              No additional milestones reviewed for this asset.
            </p>
          )}
          <h4 className="mt-4 text-sm font-semibold">
            Linked registry studies
          </h4>
          {ids.map((nct) => {
            const t = trials.find((x) => x.nctId === nct);
            return (
              <div
                key={nct}
                className="mt-2 rounded-md border border-[#2a3036] p-3"
              >
                {t ? (
                  <>
                    <Link to={studyUrl(nct)} className={link}>
                      {nct} <ArrowUpRight size={12} />
                    </Link>
                    <p className={`mt-1 ${muted}`}>
                      {prettyEnum(t.status)}
                      {t.primaryCompletionDate &&
                        " · registered primary completion: " +
                          shortDate(t.primaryCompletionDate)}
                    </p>
                  </>
                ) : (
                  <>
                    <Source href={registryLink(nct)}>{nct}</Source>
                    <p className={muted}>
                      Not included in the current snapshot; use the source
                      registry.
                    </p>
                  </>
                )}
              </div>
            );
          })}
          <p className="mt-2 text-[11px] text-[#9ba3aa]">
            Registry dates are not results announcements.
          </p>
        </div>
      </div>
    </section>
  );
}
export function ClinicalResults() {
  const [design, sd] = useState("all"),
    [prior, sp] = useState("all"),
    [len, sl] = useState("all"),
    [asset, sa] = useState("all");
  const rows = clinicalStudies
    .filter(
      (s) =>
        (design === "all" || design === s.design) &&
        (prior === "all" || prior === s.priorCD38) &&
        (len === "all" || len === s.lenalidomide) &&
        (asset === "all" || asset === s.assetId),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section aria-label="Clinical results" className="mb-12">
      <Heading
        title="Clinical results"
        copy="Trial-level evidence, not a cross-trial ranking."
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Filter
          label="Study design"
          value={design}
          onChange={sd}
          options={opts(["Randomized", "Single-arm", "Multi-cohort"])}
        />
        <Filter
          label="Prior anti-CD38"
          value={prior}
          onChange={sp}
          options={opts(["Required", "Not established", "Refractory excluded"])}
        />
        <Filter
          label="Lenalidomide"
          value={len}
          onChange={sl}
          options={opts(["Prior exposure", "Refractory", "Not established"])}
        />
        <Filter
          label="Asset"
          value={asset}
          onChange={sa}
          options={[
            all,
            ...clinicalAssets.map((a) => ({ value: a.id, label: a.brand })),
          ]}
        />
      </div>
      <p className="mb-3 text-[11px] text-[#9ba3aa]">
        {rows.length} reviewed evidence records · NR = not reached; NE = not
        estimable · HR compares arms within a study.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((s) => (
          <StudyCard s={s} key={s.id} />
        ))}
      </div>
      {!rows.length && (
        <p className={`${panel} p-5 ${muted}`}>
          No reviewed evidence matches this selection; this does not establish
          absence of evidence.
        </p>
      )}
    </section>
  );
}
export function RegulatoryIntelligence() {
  const [id, setId] = useState(clinicalAssets[0].id);
  const a = getAsset(id)!;
  const rows = indications.filter(
    (i) => i.assetId === id && i.status !== "Phase 3 study",
  );
  const obligations = signals.filter((s) => s.assetId === id && s.upcoming);
  return (
    <section
      aria-label="Indication-linked regulatory evidence"
      className="mb-10"
    >
      <Heading
        title="Indication-linked approvals"
        copy="Selected US decisions, supporting studies and postmarketing obligations."
      />
      <div className="mb-4 max-w-sm">
        <Filter
          label="Therapy"
          value={id}
          onChange={setId}
          options={clinicalAssets.map((a) => ({ value: a.id, label: a.brand }))}
        />
      </div>
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className={`${panel} p-4`}>
          <h3 className="text-sm font-semibold">
            {a.brand} · reviewed indications
          </h3>
          {rows.map((i) => (
            <div key={i.id} className="mt-3 border-t border-[#2a3036] pt-3">
              <div className="flex flex-wrap gap-2">
                <StatusChip status={i.status} />
                <span className={muted}>{shortDate(i.date)}</span>
              </div>
              <p className="mt-2 text-xs font-semibold">{i.regimen}</p>
              <p className={muted}>{i.population}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                <Source href={i.source}>FDA source</Source>
                <Source href={registryLink(i.nct)}>{i.nct}</Source>
              </div>
            </div>
          ))}
          <Link to={profileUrl(id)} className={`mt-4 ${link}`}>
            View asset timeline <ArrowUpRight size={13} />
          </Link>
        </div>
        <div className={`${panel} p-4`}>
          <h3 className="text-sm font-semibold">FDA obligations</h3>
          {obligations.length ? (
            obligations.map((s) => <SignalRow key={s.id} s={s} />)
          ) : (
            <p className={`mt-2 ${muted}`}>
              No obligations reviewed for this asset. This is not evidence that
              none exist.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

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
  obligations,
  type Development,
  type RegistryStudy,
  reviewedAsOf,
  getAsset,
  lineMatches,
  registryLink,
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
      className={`inline-flex rounded-md px-1 sm:px-2 py-1.5 text-[10px] font-semibold whitespace-nowrap ${css}`}
    >
      {compact && (
        <span className="sm:hidden">
          {status === "Approved" ? "A" : status === "Accelerated" ? "AA" : "P3"}
        </span>
      )}
      {!compact && (
        <span className="mr-1 sm:hidden">
          {status === "Approved" ? "A" : status === "Accelerated" ? "AA" : "P3"}{" "}
          ·
        </span>
      )}
      <span className={compact ? "hidden sm:inline" : ""}>
        {compact
          ? status === "Phase 3 study"
            ? "Phase 3"
            : status === "Accelerated"
              ? "Accel."
              : status
          : status}
      </span>
    </span>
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

function EventCard({ event: e }: { event: Development }) {
  const { intelligence } = useAppData();
  const id = e.assetIds[0];
  const reviewedStudy = clinicalStudies.find((s) => s.nct === e.nct);
  const shortTitle =
    reviewedStudy && e.kind.startsWith("Results")
      ? reviewedStudy.name + " · " + getAsset(reviewedStudy.assetId)?.name
      : e.title.length <= 115
        ? e.title
        : null;

  const evidence =
    e.nct &&
    (clinicalStudies.some((s) => s.nct === e.nct) ||
      intelligence.studies.some((s) => s.nct === e.nct && s.resultsDate));
  return (
    <article className={panel + " flex flex-col gap-2 p-4"}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          tone={
            e.kind.startsWith("FDA")
              ? "amber"
              : e.kind.includes("Results")
                ? "teal"
                : "blue"
          }
        >
          {e.kind}
        </Badge>
        <span className={muted}>{shortDate(e.date)}</span>
      </div>

      <h3 className="text-base font-bold leading-6">
        {shortTitle ??
          (e.nct && e.assetIds.length
            ? e.assetIds
                .slice(0, 3)
                .map((id) => getAsset(id)?.name)
                .join(" · ")
            : e.title)}
      </h3>
      {e.nct && shortTitle !== e.title && e.assetIds.length > 0 && (
        <details className={muted}>
          <summary className="cursor-pointer text-[#91a0ff]">
            Full study title
          </summary>
          {e.title}
        </details>
      )}
      <p className={muted}>{e.detail}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
        {e.kind.startsWith("FDA") && (
          <Link
            className={link}
            to={
              id && indications.some((i) => i.assetId === id)
                ? "/regulatory?asset=" + id
                : "/regulatory?view=fda"
            }
          >
            Regulatory
          </Link>
        )}
        {e.nct && (
          <Link className={link} to={studyUrl(e.nct)}>
            {e.nct}
          </Link>
        )}
        {evidence && (
          <Link className={link} to={"/evidence?study=" + e.nct}>
            Evidence
          </Link>
        )}
        {e.assetIds.slice(0, 2).map((asset) => (
          <Link key={asset} className={link} to={profileUrl(asset)}>
            {getAsset(asset)?.brand} <ArrowUpRight size={12} />
          </Link>
        ))}
        <Source href={e.source} />
      </div>
    </article>
  );
}
export function IntelligenceBrief() {
  const { intelligence: i, summary } = useAppData();
  const rank = (event: Development) =>
    event.kind.startsWith("FDA") ? 0 : event.kind.startsWith("Results") ? 1 : 2;
  const events = i.history
    .filter((e) => i.current.includes(e.id))
    .sort((a, b) => rank(a) - rank(b));
  const earlier = i.history.filter((e) => !i.current.includes(e.id));
  return (
    <section className="mt-7">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-3xl [font-family:Newsreader]">
          Weekly intelligence
        </h2>
        <Link className={link} to="/methodology">
          {i.baseline ? "Since " + snapshotDate(i.baseline) : "Baseline"} ·
          Registry through {snapshotDate(summary.generatedAt)}{" "}
          <ArrowUpRight size={12} />
        </Link>
      </div>
      <div
        className={
          "grid gap-3 " +
          (events.length === 3
            ? "lg:grid-cols-3"
            : events.length > 1
              ? "lg:grid-cols-2"
              : "")
        }
      >
        {events.slice(0, 4).map((e) => (
          <EventCard event={e} key={e.id} />
        ))}
      </div>
      {!events.length && (
        <p className={panel + " p-5 " + muted}>
          {i.baseline
            ? "No material changes detected in the compared sources."
            : "Baseline recorded. Changes will appear after the next comparison."}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
        {[
          ["More changes", events.slice(4)],
          ["Earlier developments", earlier],
        ].map(
          ([label, rows]) =>
            typeof rows !== "string" &&
            rows.length > 0 && (
              <details key={String(label)} className="open:w-full">
                <summary className="cursor-pointer text-xs font-semibold text-[#91a0ff]">
                  {String(label)} · {rows.length}
                </summary>
                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  {rows.map((e) => (
                    <EventCard key={e.id} event={e} />
                  ))}
                </div>
              </details>
            ),
        )}
        <Link className={link} to="/trials?changes=1">
          Registry changes <ArrowUpRight size={13} />
        </Link>
      </div>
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
    if (selected) {
      profileRef.current?.focus({ preventScroll: true });
      profileRef.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    }
  }, [selected]);
  const [target, setTarget] = useState("all"),
    [modality, setModality] = useState("all"),
    [prior, setPrior] = useState("all"),
    [len, setLen] = useState("all"),
    [status, setStatus] = useState("all");
  const { intelligence } = useAppData();
  const lines = [...indications, ...intelligence.lines];
  const available = clinicalAssets.filter((a) =>
    lines.some((i) => i.assetId === a.id),
  );
  const filtered = lines.filter((i) => {
    const a = getAsset(i.assetId)!;
    return (
      (target === "all" || target === a.target) &&
      (modality === "all" || modality === a.modality) &&
      (prior === "all" || prior === i.priorCD38) &&
      (len === "all" || len === i.lenRefractory) &&
      (status === "all" || status === i.status)
    );
  });
  const rows = [
    ...new Map(filtered.map((i) => [i.assetId + i.regimen, i])).values(),
  ];
  const selectAsset = (id: string) => {
    const p = new URLSearchParams(params);
    if (id) p.set("profile", id);
    else p.delete("profile");
    p.set("view", "landscape");
    setParams(p, { replace: true });
  };
  return (
    <section className="mb-12" aria-label="Treatment landscape">
      {params.has("profile") && !selected && (
        <p role="status" className={muted}>
          Profile unavailable for this name. Browse the therapy directory.
        </p>
      )}
      <Heading
        title="Lines of therapy"
        copy="US approval and phase 3 eligibility can overlap. Select a regimen for the source and study links."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Filter
          label="Target"
          value={target}
          onChange={setTarget}
          options={opts([...new Set(available.map((a) => a.target))])}
        />
        <Filter
          label="Modality"
          value={modality}
          onChange={setModality}
          options={opts([...new Set(available.map((a) => a.modality))])}
        />
        <Filter
          label="Prior anti-CD38"
          value={prior}
          onChange={setPrior}
          options={opts(["Required", "Not required", "Unknown"])}
        />
        <Filter
          label="Lenalidomide refractory"
          value={len}
          onChange={setLen}
          options={opts(["Required", "Not required", "Unknown"])}
        />
        <Filter
          label="Record type"
          value={status}
          onChange={setStatus}
          options={opts(["Approved", "Accelerated", "Phase 3 study"])}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusChip status="Approved" />
        <StatusChip status="Accelerated" />
        <StatusChip status="Phase 3 study" />
        <span className={muted}>— unclassified · {rows.length} regimens</span>
      </div>
      <div className={`mt-3 overflow-x-auto ${panel}`}>
        <table className="w-full table-fixed text-left text-xs">
          <thead className="bg-[#191e23] text-[#9ba3aa]">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 bg-[#191e23] p-1 sm:p-3 w-[36%] sm:w-[32%]"
              >
                Regimen / target
              </th>
              {[2, 3, 4, 5].map((n) => (
                <th scope="col" key={n} className="p-1 sm:p-3 text-center">
                  {n === 5 ? "5L+" : n + "L"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const a = getAsset(r.assetId)!;
              return (
                <tr
                  key={r.assetId + r.regimen}
                  className="border-t border-[#2a3036]"
                >
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-[#111418] p-1 sm:p-3 [overflow-wrap:anywhere]"
                  >
                    <button
                      onClick={() => selectAsset(a.id)}
                      className="font-semibold text-[#91a0ff] text-left hover:underline"
                    >
                      {r.regimen.startsWith("Arm ")
                        ? a.name + " · " + r.regimen
                        : r.regimen.replace(
                            "daratumumab/hyaluronidase",
                            "Dara/HA",
                          )}
                    </button>
                    <div className="mt-1 font-normal text-[#9ba3aa]">
                      {a.target} · {a.modality}
                    </div>
                  </th>
                  {[2, 3, 4, 5].map((n) => {
                    const matches = filtered.filter(
                      (i) =>
                        i.assetId === r.assetId &&
                        i.regimen === r.regimen &&
                        lineMatches(i, n),
                    );
                    return (
                      <td key={n} className="p-0.5 sm:p-2 text-center">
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
            No regimens match these filters. Try a broader selection.
          </p>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-5 text-[#9ba3aa]">
        2L = one prior line. 5L+ = four or more. Dara/HA = daratumumab and
        hyaluronidase. “Not required” means the source has no explicit
        requirement. “Unknown” indicates unclassified criteria.
      </p>
      {selected && (
        <div ref={profileRef} tabIndex={-1} className="scroll-mt-24">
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
        <Link className={link} to={studyUrl(s.nct)}>
          Study details
        </Link>{" "}
        <Link className={link} to={"/regulatory?asset=" + s.assetId}>
          Indication
        </Link>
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
  const { trials, intelligence, assets } = useAppData();

  const rows = [...indications, ...intelligence.lines].filter(
    (i) => i.assetId === id,
  );
  const linked = assets.find((x) => x.id === id);
  const studies = clinicalStudies.filter((x) => x.assetId === id);
  const extracts = intelligence.studies.filter(
    (x) => x.assetIds.includes(id) && x.resultsDate,
  );
  const timeline = intelligence.history.filter((e) => e.assetIds.includes(id));
  const related = intelligence.studies.filter((x) => x.assetIds.includes(id));

  const ids = [
    ...new Set(
      [...rows, ...studies, ...related, ...timeline].flatMap(
        (x) => x.nct ?? [],
      ),
    ),
  ];
  return (
    <section
      className={panel + " mt-5 p-5"}
      aria-label={a.brand + " asset profile"}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <Badge tone="blue">
            {a.target} · {a.modality}
          </Badge>
          <h3 className="mt-2 text-3xl [font-family:Newsreader]">{a.brand}</h3>
          <p className={muted}>
            {a.brand !== a.name && a.name} {a.sponsor && " · " + a.sponsor}
          </p>
        </div>
        <button
          className="rounded-md border border-white/15 p-2"
          onClick={onClose}
          aria-label="Close asset profile"
        >
          <X size={18} />
        </button>
      </header>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div>
          <h4 className="text-sm font-bold">
            Indications and study eligibility
          </h4>
          {rows.map((i) => (
            <div key={i.id} className="mt-3 border-t border-white/10 pt-3">
              <StatusChip status={i.status} />{" "}
              <strong className="text-xs">{i.regimen}</strong>
              <p className={muted}>{i.population}</p>
              {i.status === "Phase 3 study" ? (
                <Link to={studyUrl(i.nct)} className={link}>
                  Eligibility · {i.nct}
                </Link>
              ) : (
                <Link className={link} to={"/regulatory?asset=" + id}>
                  Indication and obligations <ArrowUpRight size={12} />
                </Link>
              )}
            </div>
          ))}
          {!rows.some((i) => i.status !== "Phase 3 study") && (
            <p className={muted}>
              US indications have not been assessed here for this asset.
            </p>
          )}
          {!a.safety && (
            <p className={"mt-2 " + muted}>
              Registry associations include background and comparator arms.
            </p>
          )}
          {a.safety && (
            <p className={"mt-3 " + muted}>
              {a.safety} <Source href={a.source}>FDA source</Source>
            </p>
          )}
        </div>
        <div>
          <h4 className="text-sm font-bold">Evidence and milestones</h4>
          {timeline.slice(0, 4).map((e) => (
            <div key={e.id} className={"mt-2 " + muted}>
              {shortDate(e.date)} · <Source href={e.source}>{e.title}</Source>
            </div>
          ))}
          {obligations
            .filter((o) => o.assetId === id)
            .map((o) => (
              <div key={o.id} className={"mt-2 " + muted}>
                {shortDate(o.date)} ·{" "}
                <Link className={link} to={"/regulatory?asset=" + id}>
                  {o.title}
                </Link>
              </div>
            ))}
          {studies.length + extracts.length > 0 ? (
            <Link className={"mt-3 " + link} to={"/evidence?asset=" + id}>
              {studies.length} reviewed analyses · {extracts.length} registry
              reports <ArrowUpRight size={12} />
            </Link>
          ) : (
            <p className={muted}>No structured results reviewed here.</p>
          )}
          <h4 className="mt-4 text-sm font-bold">Linked studies</h4>
          {ids.slice(0, 5).map((nct) => {
            const t = trials.find((x) => x.nctId === nct);
            return (
              <div className={"mt-2 " + muted} key={nct}>
                {t ? (
                  <>
                    <Link className={link} to={studyUrl(nct)}>
                      {nct}
                    </Link>{" "}
                    · {prettyEnum(t.status)}
                  </>
                ) : (
                  <>
                    <Source href={registryLink(nct)}>{nct}</Source> · Missing
                    from snapshot
                  </>
                )}
              </div>
            );
          })}
          {linked && (
            <Link
              className={"mt-3 " + link}
              to={"/trials?status=ALL&asset=" + id}
            >
              All {linked.trialCount} linked studies <ArrowUpRight size={12} />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
function PostedStudy({
  study: s,
  open,
}: {
  study: RegistryStudy;
  open: boolean;
}) {
  return (
    <details open={open} className={panel + " p-4 [overflow-wrap:anywhere]"}>
      <summary className="cursor-pointer text-sm font-semibold">
        <span className="text-[#91a0ff]">{s.nct} · </span>
        {s.name}
        <p className={"mt-1 " + muted}>
          {prettyEnum(
            s.design.allocation ||
              s.design.interventionModel ||
              "Design not reported",
          )}{" "}
          · Results posted {shortDate(s.resultsDate ?? undefined)} · Revised{" "}
          {shortDate(s.date)} {s.stale && " · Retained version"}
        </p>
      </summary>
      <details className={"my-3 " + muted}>
        <summary className="cursor-pointer text-[#91a0ff]">
          Registry eligibility and treatment arms
        </summary>
        {s.arms.map((a, i) => (
          <p key={i}>
            {a.name} · {a.drugs.join(", ")}
          </p>
        ))}
        <p className="mt-2 whitespace-pre-line">{s.criteria}</p>
      </details>
      {s.outcomes.map((m, i) => (
        <section key={i} className="mt-3 border-t border-white/10 pt-3">
          <h4 className="text-sm font-bold">{m.endpoint}</h4>
          <p className={muted}>
            {m.timeFrame} · {prettyEnum(m.parameter || "")} · {m.units}
          </p>
          <p className={muted}>
            {m.population ||
              "Analysis population not specified in this outcome."}
          </p>
          {m.definition && (
            <details className={muted}>
              <summary className="cursor-pointer text-[#91a0ff]">
                Endpoint definition
              </summary>
              {m.definition}
            </details>
          )}
          {m.values.map((v, j) => (
            <div
              key={j}
              className="mt-2 flex flex-wrap justify-between gap-2 rounded bg-white/5 p-3 text-xs"
            >
              <span>
                {v.group} · {v.groupId} · n = {v.n} {v.category}
              </span>
              <strong>
                {v.value} {m.units}{" "}
                {v.lower != null &&
                  v.upper != null &&
                  " · " +
                    (m.dispersion || "Reported limits") +
                    " " +
                    v.lower +
                    " to " +
                    v.upper}
                {v.spread != null &&
                  " · " + (m.dispersion || "Spread") + " " + v.spread}
              </strong>
            </div>
          ))}
          {m.analyses.map((a, j) => (
            <p key={j} className={"mt-2 " + muted}>
              {a.groupIds?.join(" / ")} · {a.statisticalMethod} {a.paramType}{" "}
              {a.paramValue}{" "}
              {a.ciLowerLimit &&
                a.ciUpperLimit &&
                " · " +
                  (a.ciPctValue ? a.ciPctValue + "% " : "") +
                  "CI " +
                  a.ciLowerLimit +
                  " to " +
                  a.ciUpperLimit}{" "}
              {a.pValue && " · p " + a.pValue} {a.estimateComment}
            </p>
          ))}
        </section>
      ))}
      <div className="mt-4 flex gap-4">
        <Source href={s.source + "?tab=results"}>Posted results</Source>
        <Link className={link} to={studyUrl(s.nct)}>
          Study details
        </Link>
      </div>
    </details>
  );
}
export function ClinicalResults() {
  const [params, setParams] = useSearchParams();
  const { records } = useAppData();
  const asset =
    getAsset(params.get("asset") ?? "")?.id ?? params.get("asset") ?? "all";
  const nct = params.get("study");
  const sa = (value: string) =>
    setParams(value === "all" ? {} : { asset: value });
  const posted = Object.values(records.studies)
    .filter(
      (s) =>
        s.outcomes.length &&
        (!nct || s.nct === nct) &&
        (asset === "all" || s.assetIds.includes(asset)),
    )
    .sort((a, b) => (b.resultsDate ?? "").localeCompare(a.resultsDate ?? ""));
  const [design, sd] = useState("all"),
    [prior, sp] = useState("all"),
    [len, sl] = useState("all");
  const rows = clinicalStudies
    .filter(
      (s) =>
        (!nct || s.nct === nct) &&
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
        copy="Compare arms only within a study. Single-arm response rates depend on the analysis population."
      />
      {nct && (
        <button onClick={() => sa("all")} className={link}>
          Clear study · {nct} <X size={14} />
        </button>
      )}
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
            ...clinicalAssets
              .filter(
                (a) =>
                  clinicalStudies.some((s) => s.assetId === a.id) ||
                  Object.values(records.studies).some(
                    (s) => s.outcomes.length && s.assetIds.includes(a.id),
                  ),
              )
              .map((a) => ({ value: a.id, label: a.brand })),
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
          No reviewed analysis matches these filters. Registry coverage is
          separate.
        </p>
      )}

      <h2 className="mt-8 text-2xl [font-family:Newsreader]">
        Registry results · {posted.length}
      </h2>
      <p className={"mb-3 " + muted}>
        Selected posted primary outcomes. Study and asset filters apply here,
        including comparator arms. Design and exposure filters apply to reviewed
        analyses above. Registry groups may differ from FDA populations.
      </p>
      <div className="grid gap-3">
        {posted.map((s) => (
          <PostedStudy key={s.nct} study={s} open={!!nct} />
        ))}
        {!posted.length && (
          <p className={muted}>
            No structured registry results in this selection.
          </p>
        )}
      </div>
    </section>
  );
}
export function RegulatoryIntelligence() {
  const [params, setParams] = useSearchParams();
  const { intelligence, records } = useAppData();
  const a = getAsset(params.get("asset") ?? clinicalAssets[0].id);
  if (!a)
    return (
      <Link className={link} to="/regulatory">
        Unknown therapy · reset selection
      </Link>
    );
  const id = a.id;
  const setId = (asset: string) => setParams({ asset });
  const labels = Object.values(records.labels).filter((l) => l.assetId === id);
  const listed = intelligence.obligations.filter((o) => o.assetId === id);

  const rows = indications.filter(
    (i) => i.assetId === id && i.status !== "Phase 3 study",
  );
  const dates = obligations.filter((o) => o.assetId === id);
  return (
    <section
      aria-label="Indication-linked regulatory evidence"
      className="mb-10"
    >
      <Heading
        title="US indications"
        copy="Selected US decisions, supporting studies and postmarketing obligations."
      />
      <div className="mb-4 max-w-sm">
        <Filter
          label="Therapy"
          value={id}
          onChange={setId}
          options={clinicalAssets
            .filter(
              (a) =>
                indications.some((i) => i.assetId === a.id) ||
                intelligence.obligations.some((o) => o.assetId === a.id) ||
                Object.values(records.labels).some((l) => l.assetId === a.id),
            )
            .map((a) => ({
              value: a.id,
              label: a.brand === a.name ? a.name : a.brand + " · " + a.name,
            }))}
        />
      </div>
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className={`${panel} p-4`}>
          <h3 className="text-sm font-semibold">
            {a.brand} · {rows.length ? "reviewed indications" : "label records"}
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
                <Link className={link} to={studyUrl(i.nct)}>
                  {i.nct}
                </Link>{" "}
                <Link className={link} to={"/evidence?study=" + i.nct}>
                  Study evidence
                </Link>
              </div>
            </div>
          ))}
          {!rows.length && (
            <p className={muted}>
              US approval status has not been reviewed here. Check the source
              label.
            </p>
          )}
          {labels.map((l) => (
            <details key={l.setId} className={"mt-4 " + muted}>
              <summary className="cursor-pointer font-bold text-[#91a0ff]">
                Label wording · v{l.version} · {shortDate(l.effective)}{" "}
                {l.stale && " · Retained"}
              </summary>
              <p className="my-2">{l.text}</p>
              <Source href={l.source}>DailyMed · {l.setId}</Source>
            </details>
          ))}
          <Link to={profileUrl(id)} className={`mt-4 ${link}`}>
            View asset timeline <ArrowUpRight size={13} />
          </Link>
        </div>
        <div className={`${panel} p-4`}>
          <h3 className="text-sm font-semibold">FDA obligations</h3>

          {dates.map((o) => (
            <div className="mt-3" key={o.id}>
              <Source href={o.source}>
                {o.title} · {shortDate(o.date)}
              </Source>
              <p className={muted}>{o.detail}</p>
              {o.nct && (
                <Link className={link} to={studyUrl(o.nct)}>
                  {o.nct}
                </Link>
              )}
            </div>
          ))}
          {listed.map((o) => (
            <div key={o.id} className={"mt-3 " + muted}>
              <strong className="text-[#e5bc75]">
                Original FDA projection · {shortDate(o.projected ?? undefined)}
              </strong>
              <p>Completion status unverified.</p>
              <details className="mt-2">
                <summary className="cursor-pointer text-[#91a0ff]">
                  Requirement and indication
                </summary>
                <p>{o.indication}</p>
                <p className="my-2">{o.requirement}</p>
              </details>
              <Source href={o.source}>FDA ongoing approvals</Source>
            </div>
          ))}
          {!dates.length && !listed.length && (
            <p className={muted}>
              No requirement captured for this asset. Other obligations may
              apply.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

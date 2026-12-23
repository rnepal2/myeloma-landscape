import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { IntelligenceBrief } from "../components/intelligence/ClinicalIntelligence";
import { TargetMatrix } from "../components/intelligence/TargetMatrix";

import { MetricCard } from "../components/ui/MetricCard";
import { SectionHeading } from "../components/ui/SectionHeading";
import { SourceNote } from "../components/ui/SourceNote";
import { ScrollList } from "../components/ui/ScrollList";
import { useAppData } from "../context/AppDataContext";
import { shortDate } from "../lib/format";
export function OverviewPage() {
  const { summary, strategic } = useAppData();
  return (
    <section className="mx-auto max-w-[1200px] px-6 py-10 sm:py-12">
      <h1 className="max-w-3xl text-balance [font-family:Newsreader] text-4xl font-medium leading-[1.05] tracking-[-0.03em] sm:text-5xl">
        Multiple myeloma <span className="text-[#91a0ff]">landscape</span>
      </h1>
      <p className="mt-5 max-w-2xl text-base leading-7 text-[#9ba3aa]">
        Track changes in trials, evidence and US indications across multiple
        myeloma therapies.
      </p>
      <div className="mt-4 hidden sm:flex flex-wrap gap-3">
        <Link
          to="/trials"
          className="inline-flex items-center gap-2 rounded-md bg-[#788aff] px-4 py-3 text-xs font-bold text-[#090b0e] no-underline"
        >
          Explore studies <ArrowRight size={15} />
        </Link>
        <Link
          to="/pipeline"
          className="rounded-md border border-white/15 px-4 py-3 text-xs font-bold text-[#d9deee] no-underline"
        >
          Compare treatment lines
        </Link>
      </div>
      <div className="my-5 grid grid-cols-3 overflow-hidden rounded-lg border border-white/10">
        <MetricCard
          label="Active studies"
          value={summary.activeTrialCount.toLocaleString()}
          note="Interventional trials"
          accent
          compact
        />
        <MetricCard
          label="Recruiting"
          value={summary.recruitingTrialCount.toLocaleString()}
          note="Recruiting interventional studies"
          compact
        />
        <MetricCard
          label="Phase 3 dates"
          value={strategic.lateStageMilestones.length}
          note="Registered dates within 18 months"
          compact
        />
      </div>
      <IntelligenceBrief />
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section className="min-w-0">
          <SectionHeading
            title="Phase 3 activity"
            copy="Active interventional studies by target. Combination studies may appear more than once."
          />
          <div className="mt-4 grid gap-3">
            {[...strategic.targetLandscape]
              .sort((a, b) => b.phase3Trials - a.phase3Trials)
              .slice(0, 7)
              .map((row) => (
                <Link
                  key={row.target}
                  to={
                    "/trials?phase=PHASE3&target=" +
                    encodeURIComponent(row.target)
                  }
                  className="grid grid-cols-[8rem_1fr_2rem] items-center gap-3 text-xs text-[#d9deee] hover:text-[#91a0ff]"
                >
                  <span>{row.target}</span>
                  <span className="h-2 overflow-hidden rounded bg-white/5">
                    <span
                      className="block h-full rounded bg-[#8595ff]"
                      style={{
                        width:
                          (100 * row.phase3Trials) /
                            Math.max(
                              1,
                              ...strategic.targetLandscape.map(
                                (x) => x.phase3Trials,
                              ),
                            ) +
                          "%",
                      }}
                    />
                  </span>
                  <strong className="text-right">{row.phase3Trials}</strong>
                </Link>
              ))}
          </div>
          <Link
            className="mt-6 inline-flex items-center gap-1 text-xs text-[#91a0ff]"
            to="/trials?changes=1"
          >
            Recent registry changes <ArrowRight size={14} />
          </Link>
        </section>
        <aside>
          <SectionHeading
            title="Upcoming Phase 3 dates"
            copy="Registered primary-completion dates, which may change. They are not expected results-release dates."
          />
          <ScrollList
            label="Upcoming Phase 3 dates"
            count={strategic.lateStageMilestones.length}
          >
            {strategic.lateStageMilestones.map((item) => (
              <article
                key={item.nctId}
                className="border-t border-white/10 py-5"
              >
                <p className="text-xs font-bold text-[#91a0ff]">
                  {shortDate(item.date)}
                </p>
                <Link
                  to={`/trials?status=ALL&study=${item.nctId}`}
                  className="mt-2 block text-sm font-semibold leading-6 text-[#e3e7ef] no-underline"
                >
                  {item.title}
                </Link>
                <p className="mt-2 text-xs text-[#9ba3aa]">{item.sponsor}</p>
              </article>
            ))}
          </ScrollList>
          {!strategic.lateStageMilestones.length && (
            <p className="text-sm text-[#9ba3aa]">
              No matching dates are reported in this snapshot.
            </p>
          )}
          <Link
            className="mt-4 inline-flex items-center gap-2 text-xs text-[#91a0ff]"
            to="/trials?phase=PHASE3&sort=completion"
          >
            Explore Phase 3 studies <ArrowRight size={13} />
          </Link>
        </aside>
      </div>
      <div className="mt-14">
        <SectionHeading
          title="Studies by target family"
          copy="Distinct active studies containing a classified intervention. Combination studies can appear in multiple rows; background and comparator therapies are included."
        />
        <TargetMatrix rows={strategic.targetLandscape} />
        <SourceNote>
          Mappings describe recorded interventions, including background
          treatments. Counts do not measure clinical benefit or development
          success.
        </SourceNote>
      </div>
    </section>
  );
}

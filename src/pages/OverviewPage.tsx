import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { IntelligenceBrief } from "../components/intelligence/ClinicalIntelligence";
import { TargetMatrix } from "../components/intelligence/TargetMatrix";
import { MetricCard } from "../components/ui/MetricCard";
import { SectionHeading } from "../components/ui/SectionHeading";
import { useAppData } from "../context/AppDataContext";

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
          note="Primary completion within 18 months"
          to="/trials?phase=PHASE3_UPCOMING"
          compact
        />
      </div>
      <IntelligenceBrief />
      <section className="mt-8">
        <SectionHeading
          title="Studies by target family"
          copy="Active interventional studies can appear under multiple targets, including those of background and comparator therapies."
        />
        <TargetMatrix rows={strategic.targetLandscape} />
      </section>
    </section>
  );
}

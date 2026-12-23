import type { RegulatoryEvent } from "../types";
export const reviewedAsOf = "2026-12-22";
export const briefWeekStart = "2026-12-21";
const fda = (slug: string) =>
  "https://www.fda.gov/drugs/cancer-approvals/" + slug;
const aa = "https://www.fda.gov/media/197473/download?attachment=";
const al = "https://www.fda.gov/media/197454/download?attachment=";
const tec = fda(
  "fda-approves-teclistamab-relapsed-or-refractory-multiple-myeloma",
);
const td = fda(
  "fda-approves-teclistamab-combination-daratumumab-hyaluronidase-fihj-relapsed-or-refractory-multiple",
);
const tal = fda(
  "fda-approves-two-additional-multiple-myeloma-indications-talquetamab-tgvs",
);
const tl =
  "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/761342s022lbl.pdf";
const cil =
  "https://www.fda.gov/vaccines-blood-biologics/cellular-gene-therapy-products/carvykti";
const ide = "https://www.fda.gov/vaccines-blood-biologics/abecma";
const lin = fda(
  "fda-grants-accelerated-approval-linvoseltamab-gcpt-relapsed-or-refractory-multiple-myeloma",
);
const el = fda(
  "fda-grants-accelerated-approval-elranatamab-bcmm-multiple-myeloma",
);
const bel = fda(
  "fda-approves-belantamab-mafodotin-blmf-relapsed-or-refractory-multiple-myeloma",
);
const ib = fda(
  "fda-grants-accelerated-approval-iberdomide-daratumumab-and-hyaluronidase-fihj-and-dexamethasone",
);
const aid = "anitocabtagene-autoleucel",
  cid = "ciltacabtagene-autoleucel",
  iid = "idecabtagene-vicleucel",
  bid = "belantamab-mafodotin";
export type ClinicalAsset = {
  id: string;
  name: string;
  brand: string;
  sponsor: string;
  target: string;
  modality: string;
  safety: string;
  source: string;
};
const asset = (
  id: string,
  name: string,
  brand: string,
  sponsor: string,
  target: string,
  modality: string,
  safety: string,
  source: string,
): ClinicalAsset => ({
  id,
  name,
  brand,
  sponsor,
  target,
  modality,
  safety,
  source,
});
export const clinicalAssets = [
  asset(
    aid,
    "Anitocabtagene autoleucel",
    "Zenddmya",
    "Kite / Gilead",
    "BCMA",
    "CAR-T",
    "Boxed warning: CRS, ICANS, IEC-HS, prolonged cytopenia and secondary hematologic malignancies.",
    al,
  ),
  asset(
    "teclistamab",
    "Teclistamab",
    "Tecvayli",
    "Janssen",
    "BCMA",
    "Bispecific",
    "Boxed warning for CRS and neurologic toxicity; REMS.",
    tec,
  ),
  asset(
    "talquetamab",
    "Talquetamab",
    "Talvey",
    "Janssen",
    "GPRC5D",
    "Bispecific",
    "Boxed warning for CRS and neurologic toxicity; REMS; oral toxicity and weight loss.",
    tl,
  ),
  asset(
    cid,
    "Ciltacabtagene autoleucel",
    "Carvykti",
    "Janssen / Legend",
    "BCMA",
    "CAR-T",
    "FDA added boxed warning for immune effector cell-associated enterocolitis in October 2025; see full label.",
    cil,
  ),
  asset(
    iid,
    "Idecabtagene vicleucel",
    "Abecma",
    "Bristol Myers Squibb",
    "BCMA",
    "CAR-T",
    "See FDA prescribing information and medication guide for boxed warnings and safety data.",
    ide,
  ),
  asset(
    "linvoseltamab",
    "Linvoseltamab",
    "Lynozyfic",
    "Regeneron",
    "BCMA",
    "Bispecific",
    "Boxed warning for CRS and neurologic toxicity; REMS.",
    lin,
  ),
  asset(
    "elranatamab",
    "Elranatamab",
    "Elrexfio",
    "Pfizer",
    "BCMA",
    "Bispecific",
    "Boxed warning for CRS and neurologic toxicity; REMS.",
    el,
  ),
  asset(
    bid,
    "Belantamab mafodotin",
    "Blenrep",
    "GSK",
    "BCMA",
    "ADC",
    "Boxed warning for ocular toxicity; REMS.",
    bel,
  ),
  asset(
    "iberdomide",
    "Iberdomide",
    "Zenbexus",
    "Bristol Myers Squibb",
    "Cereblon",
    "CELMoD",
    "Boxed warning for embryo-fetal toxicity and serious venous and arterial thromboembolism; REMS.",
    ib,
  ),
];
export type Status = "Approved" | "Accelerated" | "Phase 3 study";
export type Requirement = "Required" | "Not required";
export type Indication = {
  id: string;
  assetId: string;
  regimen: string;
  minPrior: number;
  maxPrior?: number;
  status: Status;
  priorCD38: Requirement;
  lenRefractory: Requirement;
  population: string;
  date: string;
  source: string;
  nct: string;
};
const ind = (
  id: string,
  assetId: string,
  regimen: string,
  minPrior: number,
  status: Status,
  priorCD38: Requirement,
  lenRefractory: Requirement,
  population: string,
  date: string,
  source: string,
  nct: string,
  maxPrior?: number,
): Indication => ({
  id,
  assetId,
  regimen,
  minPrior,
  status,
  priorCD38,
  lenRefractory,
  population,
  date,
  source,
  nct,
  maxPrior,
});
export const indications = [
  ind(
    "anito-approved",
    aid,
    "Anito-cel",
    3,
    "Accelerated",
    "Required",
    "Not required",
    "Adults with RRMM after ≥3 prior lines including PI, IMiD and anti-CD38 antibody.",
    "2026-12-21",
    al,
    "NCT05396885",
  ),
  ind(
    "anito-earlier",
    aid,
    "Anito-cel",
    1,
    "Phase 3 study",
    "Required",
    "Not required",
    "1–3 prior lines including IMiD and anti-CD38 antibody; prior BCMA therapy and T-cell engagers excluded.",
    "2026-12-21",
    "https://www.cancer.gov/research/participate/clinical-trials-search/v?id=NCI-2024-05712",
    "NCT06413498",
    3,
  ),
  ind(
    "tec-1",
    "teclistamab",
    "Teclistamab",
    1,
    "Approved",
    "Required",
    "Not required",
    "One prior line including IMiD and anti-CD38 antibody.",
    "2026-12-10",
    tec,
    "NCT05572515",
    1,
  ),
  ind(
    "tec-2",
    "teclistamab",
    "Teclistamab",
    2,
    "Approved",
    "Required",
    "Not required",
    "≥2 prior lines including PI, IMiD and anti-CD38 antibody.",
    "2026-12-10",
    tec,
    "NCT05572515",
  ),
  ind(
    "tec-dara",
    "teclistamab",
    "Teclistamab + Dara",
    1,
    "Approved",
    "Not required",
    "Not required",
    "≥1 prior line including PI and IMiD.",
    "2026-03-05",
    td,
    "NCT05083169",
  ),
  ind(
    "tal-mono",
    "talquetamab",
    "Talquetamab",
    4,
    "Approved",
    "Required",
    "Not required",
    "≥4 prior lines including PI, IMiD and anti-CD38 antibody; converted to traditional approval Dec 10.",
    "2026-12-10",
    tl,
    "NCT05455320",
  ),
  ind(
    "tal-dara",
    "talquetamab",
    "Talquetamab + Dara ± Pom",
    1,
    "Approved",
    "Not required",
    "Not required",
    "≥1 prior line including PI and IMiD.",
    "2026-12-10",
    tl,
    "NCT05455320",
  ),
  ind(
    "cilta",
    cid,
    "Cilta-cel",
    1,
    "Approved",
    "Not required",
    "Required",
    "≥1 prior line including PI and IMiD; lenalidomide-refractory disease.",
    "2024-04-05",
    cil,
    "NCT04181827",
  ),
  ind(
    "ide",
    iid,
    "Ide-cel",
    2,
    "Approved",
    "Required",
    "Not required",
    "≥2 prior lines including PI, IMiD and anti-CD38 antibody.",
    "2024-04-04",
    ide,
    "NCT03651128",
  ),
  ind(
    "lin",
    "linvoseltamab",
    "Linvoseltamab",
    4,
    "Accelerated",
    "Required",
    "Not required",
    "≥4 prior lines including PI, IMiD and anti-CD38 antibody.",
    "2025-07-02",
    lin,
    "NCT03761108",
  ),
  ind(
    "elra",
    "elranatamab",
    "Elranatamab",
    4,
    "Accelerated",
    "Required",
    "Not required",
    "≥4 prior lines including PI, IMiD and anti-CD38 antibody.",
    "2023-08-14",
    el,
    "NCT04649359",
  ),
  ind(
    "bel",
    bid,
    "Belantamab + Vd",
    2,
    "Approved",
    "Not required",
    "Not required",
    "≥2 prior lines including PI and IMiD. Pivotal trial excluded daratumumab-refractory or intolerant patients.",
    "2025-10-23",
    bel,
    "NCT04246047",
  ),
  ind(
    "iber",
    "iberdomide",
    "Iberdomide + Dara + Dex",
    1,
    "Accelerated",
    "Not required",
    "Not required",
    "≥1 prior line including PI and IMiD. Pivotal study excluded anti-CD38-refractory disease.",
    "2026-08-13",
    ib,
    "NCT04975997",
  ),
];
export type Result = {
  endpoint: string;
  value: string;
  population: string;
  interval?: string;
};
export type ClinicalStudy = {
  id: string;
  assetId: string;
  nct: string;
  name: string;
  design: "Randomized" | "Single-arm" | "Multi-cohort";
  population: string;
  priorCD38: "Required" | "Not established" | "Refractory excluded";
  lenalidomide: "Prior exposure" | "Refractory" | "Not established";
  comparator?: string;
  source: string;
  date: string;
  results: Result[];
  detail?: string;
};
const res = (
  endpoint: string,
  value: string,
  population: string,
  interval?: string,
): Result => ({ endpoint, value, population, interval });
const study = (
  id: string,
  assetId: string,
  nct: string,
  name: string,
  design: ClinicalStudy["design"],
  population: string,
  priorCD38: ClinicalStudy["priorCD38"],
  lenalidomide: ClinicalStudy["lenalidomide"],
  source: string,
  date: string,
  results: Result[],
  comparator?: string,
  detail?: string,
): ClinicalStudy => ({
  id,
  assetId,
  nct,
  name,
  design,
  population,
  priorCD38,
  lenalidomide,
  source,
  date,
  results,
  comparator,
  detail,
});
export const clinicalStudies = [
  study(
    "anito-fda",
    aid,
    "NCT05396885",
    "iMMagine-1 · FDA label",
    "Single-arm",
    "≥3 prior lines, PI / IMiD / anti-CD38; 87% triple-class refractory in efficacy population.",
    "Required",
    "Not established",
    al,
    "2026-12-21",
    [
      res("ORR", "95%", "107/113 efficacy-evaluable", "95% CI 88.8–98.0%"),
      res(
        "ORR",
        "83%",
        "129 leukapheresed; FDA-adjudicated",
        "95% CI 75.3–89.0%",
      ),
      res(
        "Median DOR",
        "25.6 months",
        "107 responders; median DOR follow-up 14.0 months",
        "95% CI 20.3–NE",
      ),
    ],
    undefined,
    "Different analysis populations, not different drug performance.",
  ),
  study(
    "anito-paper",
    aid,
    "NCT05396885",
    "iMMagine-1 · NEJM analysis",
    "Single-arm",
    "≥3 prior lines; refractory to last therapy; 117 infused and efficacy-evaluable; median follow-up 23.5 months.",
    "Required",
    "Not established",
    "https://pubmed.ncbi.nlm.nih.gov/43183165/",
    "2026-12-12",
    [
      res("ORR", "96%", "117 infused and evaluable", "97.5% CI 89–99%"),
      res("CR or sCR", "76%", "117 infused and evaluable", "97.5% CI 66–84%"),
    ],
    undefined,
    "Publication analysis, not the FDA label's analysis population.",
  ),
  study(
    "tec-9",
    "teclistamab",
    "NCT05572515",
    "MajesTEC-9",
    "Randomized",
    "1–3 prior lines including anti-CD38 antibody and lenalidomide.",
    "Required",
    "Prior exposure",
    tec,
    "2026-12-10",
    [
      res(
        "PFS hazard ratio",
        "0.29",
        "296 teclistamab vs 297 control",
        "95% CI 0.23–0.38",
      ),
      res("Median PFS", "NR vs 8.2 months", "Same randomized groups"),
      res(
        "OS hazard ratio",
        "0.60",
        "Same randomized groups",
        "95% CI 0.43–0.83",
      ),
    ],
    "PVd or Kd",
  ),
  study(
    "tec-3",
    "teclistamab",
    "NCT05083169",
    "MajesTEC-3",
    "Randomized",
    "RRMM after prior therapy; combination evidence, not monotherapy.",
    "Not established",
    "Not established",
    td,
    "2026-03-05",
    [
      res(
        "PFS hazard ratio",
        "0.17",
        "291 Tec-Dara vs 296 control",
        "95% CI 0.12–0.23",
      ),
      res("Median PFS", "NR vs 18.1 months", "Same randomized groups"),
    ],
    "DPd or DVd",
  ),
  study(
    "tal-3",
    "talquetamab",
    "NCT05455320",
    "MonumenTAL-3",
    "Randomized",
    "≥1 prior therapy including PI and lenalidomide.",
    "Not established",
    "Prior exposure",
    tal,
    "2026-12-10",
    [
      res(
        "PFS HR (TAL-DP)",
        "0.28",
        "287 TAL-DP vs 290 DPd",
        "95% CI 0.20–0.40",
      ),
      res("PFS HR (TAL-D)", "0.33", "287 TAL-D vs 290 DPd", "95% CI 0.24–0.46"),
    ],
    "DPd",
    "Combination regimens, not monotherapy.",
  ),
  study(
    "cilta-4",
    cid,
    "NCT04181827",
    "CARTITUDE-4",
    "Randomized",
    "1–3 prior lines, lenalidomide refractory.",
    "Not established",
    "Refractory",
    "https://www.fda.gov/media/178689/download#page=167",
    "2024-04-05",
    [
      res(
        "PFS hazard ratio",
        "0.41",
        "FDA review, randomized ITT; cutoff Nov 1, 2022",
        "95% CI 0.30–0.56",
      ),
      res("Median PFS", "NR vs 12 months", "Same FDA analysis"),
    ],
    "Standard therapy",
    "FDA primary analysis, not alternative weighted estimates.",
  ),
  study(
    "ide-3",
    iid,
    "NCT03651128",
    "KarMMa-3",
    "Randomized",
    "Triple-class-exposed RRMM after 2–4 prior regimens.",
    "Required",
    "Not established",
    "https://www.fda.gov/media/176989/download#page=5",
    "2024-03-15",
    [
      res(
        "PFS hazard ratio",
        "0.49",
        "Randomized FDA ODAC primary analysis",
        "95% CI 0.379–0.647",
      ),
      res("Median PFS", "13.3 vs 4.4 months", "Same FDA analysis"),
    ],
    "Standard regimens",
    "Early OS data immature at this analysis.",
  ),
  study(
    "lin-1",
    "linvoseltamab",
    "NCT03761108",
    "LINKER-MM1",
    "Multi-cohort",
    "≥4 prior lines, PI / IMiD / anti-CD38 efficacy subset. Prior BCMA bispecific, T-cell engager or BCMA CAR-T excluded.",
    "Required",
    "Not established",
    lin,
    "2025-07-02",
    [
      res("ORR", "70%", "80 efficacy patients", "95% CI 59–80%"),
      res(
        "12-month DOR rate",
        "72%",
        "Responders; median follow-up 11.3 months",
        "95% CI 54–84%",
      ),
    ],
  ),
  study(
    "elra-3",
    "elranatamab",
    "NCT04649359",
    "MagnetisMM-3",
    "Single-arm",
    "≥4 prior lines, triple-class refractory; BCMA-naïve efficacy population.",
    "Required",
    "Not established",
    el,
    "2023-08-14",
    [
      res(
        "ORR",
        "57.7%",
        "97 patients at recommended dose",
        "95% CI 47.3–67.7%",
      ),
      res(
        "Median DOR",
        "NR",
        "Responders; median follow-up 11.1 months",
        "95% CI 12 months–NR",
      ),
    ],
  ),
  study(
    "bel-7",
    bid,
    "NCT04246047",
    "DREAMM-7",
    "Randomized",
    "FDA efficacy subset ≥2 lines including PI and IMiD; daratumumab-refractory/intolerant and prior BCMA therapy excluded.",
    "Refractory excluded",
    "Not established",
    bel,
    "2025-10-23",
    [
      res(
        "PFS hazard ratio",
        "0.31",
        "108 BVd vs 109 DVd efficacy subset",
        "95% CI 0.21–0.47",
      ),
      res("Median PFS", "31.3 vs 10.4 months", "Same subset"),
      res("OS hazard ratio", "0.49", "Same subset", "95% CI 0.32–0.76"),
    ],
    "DVd",
  ),
  study(
    "iber-excaliber",
    "iberdomide",
    "NCT04975997",
    "EXCALIBER-RRMM",
    "Randomized",
    "1–2 prior lines; anti-CD38-refractory and bortezomib-refractory disease excluded.",
    "Refractory excluded",
    "Not established",
    ib,
    "2026-08-13",
    [
      res(
        "MRD-negative CR",
        "41% vs 21%",
        "207 IberDd vs 213 DVd primary efficacy population",
        "95% CI 34–48% vs 15–27%",
      ),
    ],
    "DVd",
    "Accelerated approval relied on MRD-negative CR, not verified survival benefit.",
  ),
];
export type Signal = {
  id: string;
  assetId: string;
  date: string;
  kind:
    | "FDA action"
    | "FDA announcement"
    | "Study publication"
    | "FDA obligation"
    | "Review target";
  title: string;
  detail: string;
  source: string;
  nct?: string;
  upcoming?: boolean;
};
export const signals: Signal[] = [
  {
    id: "anito-action",
    assetId: aid,
    date: "2026-12-21",
    kind: "FDA action",
    title: "Anito-cel receives accelerated approval",
    detail:
      "4L+ RRMM; ORR 95% of 113 evaluable vs 83% of 129 leukapheresed. Continued approval contingent on confirming clinical benefit.",
    source: aa,
    nct: "NCT05396885",
  },
  {
    id: "anito-notice",
    assetId: aid,
    date: "2026-12-22",
    kind: "FDA announcement",
    title: "Public FDA announcement (action Dec 21)",
    detail: "Announcement date, not a second approval.",
    source:
      "https://www.fda.gov/vaccines-blood-biologics/whats-new-biologics/cber-statement-fda-approval-zenddmya-relapsed-or-refractory-multiple-myeloma",
    nct: "NCT05396885",
  },
  {
    id: "anito-paper",
    assetId: aid,
    date: "2026-12-12",
    kind: "Study publication",
    title: "iMMagine-1 publication",
    detail:
      "117 infused and efficacy-evaluable; 96% ORR (97.5% CI 89–99%). Distinct analysis from FDA label.",
    source: "https://pubmed.ncbi.nlm.nih.gov/43183165/",
    nct: "NCT05396885",
  },
  {
    id: "anito-target",
    assetId: aid,
    date: "2026-12-23",
    kind: "Review target",
    title: "Former FDA target date",
    detail: "Superseded by Dec 21 approval, not an upcoming decision.",
    source:
      "https://www.sec.gov/Archives/edgar/data/1786205/000119312526076876/aclx-20251231.htm",
    nct: "NCT05396885",
  },
  {
    id: "anito-confirm",
    assetId: aid,
    date: "2031-12-31",
    kind: "FDA obligation",
    title: "iMMagine-3 study completion",
    detail:
      "Randomized 2L–4L trial against investigator-choice regimens; FDA verification uses PFS and OS. Not a readout forecast or earlier-line approval.",
    source: aa,
    nct: "NCT06413498",
    upcoming: true,
  },
  {
    id: "anito-report",
    assetId: aid,
    date: "2032-12-31",
    kind: "FDA obligation",
    title: "iMMagine-3 final report due",
    detail: "FDA postmarketing deadline, not a commercial milestone.",
    source: aa,
    nct: "NCT06413498",
    upcoming: true,
  },
  {
    id: "tec-action",
    assetId: "teclistamab",
    date: "2026-12-10",
    kind: "FDA action",
    title: "Teclistamab expands to earlier-line monotherapy",
    detail:
      "MajesTEC-9: PFS HR 0.29 vs PVd/Kd in anti-CD38 and lenalidomide-exposed population.",
    source: tec,
    nct: "NCT05572515",
  },
  {
    id: "tal-action",
    assetId: "talquetamab",
    date: "2026-12-10",
    kind: "FDA action",
    title: "Talquetamab combinations approved in 2L+",
    detail:
      "MonumenTAL-3: PFS HR 0.28 / 0.33 vs DPd; 5L+ monotherapy converts to traditional approval.",
    source: tal,
    nct: "NCT05455320",
  },
];
export const getAsset = (id: string) => clinicalAssets.find((a) => a.id === id);
export const registryLink = (nct: string) =>
  "https://clinicaltrials.gov/study/" + nct;
export const lineMatches = (i: Indication, line: number) =>
  line - 1 >= i.minPrior &&
  (i.maxPrior === undefined || line - 1 <= i.maxPrior);
export const latestSignals = signals
  .filter(
    (s) =>
      !s.upcoming &&
      s.kind !== "FDA announcement" &&
      s.kind !== "Review target",
  )
  .sort((a, b) => b.date.localeCompare(a.date));
// A registry/notice refresh never creates clinical assertions. Publish source
// events with their original dates and flag new dated actions for human review.
export const pendingFDA = (events: RegulatoryEvent[]) =>
  events
    .filter((e) => e.date > reviewedAsOf)
    .sort((a, b) => b.date.localeCompare(a.date));

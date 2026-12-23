import reviewed from "../../config/reviewed.json";
import ontology from "../../config/ontology.json";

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
export type Status = "Approved" | "Accelerated" | "Phase 3 study";
export type Requirement = "Required" | "Not required" | "Unknown";
export type Indication = {
  id: string;
  assetId: string;
  regimen: string;
  minPrior: number;
  maxPrior?: number | null;
  status: Status;
  priorCD38: Requirement;
  lenRefractory: Requirement;
  population: string;
  date: string;
  source: string;
  nct: string;
};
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
export const { reviewedAsOf, obligations } = reviewed;
export const indications = reviewed.indications as Indication[];
export const clinicalStudies = reviewed.clinicalStudies as ClinicalStudy[];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const clinicalAssets: ClinicalAsset[] = [
  ...reviewed.clinicalAssets,
  ...ontology.assets
    .filter((a) => !reviewed.clinicalAssets.some((b) => a.name === b.name))
    .map((a) => ({
      id: normalize(a.name),
      name: a.name,
      brand: a.name,
      target: a.target,
      modality: a.modality,
      sponsor: "",
      safety: "",
      source: "",
    })),
];
const lookup = new Map(
  clinicalAssets.flatMap((a) =>
    [
      a.name,
      a.brand,
      ...(ontology.assets.find((b) => b.name === a.name)?.aliases ?? []),
    ].map((name) => [normalize(name), a] as const),
  ),
);
export const getAsset = (value: string) => lookup.get(normalize(value));
export const registryLink = (nct: string) =>
  "https://clinicaltrials.gov/study/" + nct;
export const lineMatches = (i: Indication, line: number) =>
  line - 1 >= i.minPrior && (i.maxPrior == null || line - 1 <= i.maxPrior);

export type Development = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  date: string;
  observedAt: string;
  assetIds: string[];
  nct: string | null;
  source: string;
};
export type RegistryStudy = {
  nct: string;
  name: string;
  source: string;
  resultsDate: string | null;
  date: string;
  checkedAt: string;
  stale: boolean;
  assetIds: string[];
  design: { allocation?: string; interventionModel?: string };
  criteria: string;
  arms: { name: string; role: string; drugs: string[] }[];
  outcomes: {
    endpoint: string;
    definition?: string;
    population?: string;
    timeFrame: string;
    units: string;
    parameter?: string;
    dispersion?: string;
    values: {
      group: string;
      groupId: string;
      category: string;
      n: string;
      value: string;
      lower?: string;
      upper?: string;
      spread?: string;
    }[];
    analyses: {
      groupIds: string[];
      statisticalMethod?: string;
      paramType?: string;
      paramValue?: string;
      ciPctValue?: string;
      ciLowerLimit?: string;
      ciUpperLimit?: string;
      pValue?: string;
      estimateComment?: string;
    }[];
  }[];
};
export type Intelligence = {
  generatedAt: string;
  baseline: string | null;
  current: string[];
  history: Development[];
  queued: number;
  lines: Indication[];
  issues: { id: string; status: string; retained: boolean; source: string }[];
  studies: Pick<
    RegistryStudy,
    "nct" | "assetIds" | "resultsDate" | "date" | "stale"
  >[];
  obligations: {
    id: string;
    assetId: string | null;
    date: string;
    requirement: string;
    projected: string | null;
    product: string;
    indication: string;
    source: string;
  }[];
};
export type RecordsData = {
  studies: Record<string, RegistryStudy>;
  labels: Record<
    string,
    {
      assetId: string;
      setId: string;
      text: string;
      version: number;
      effective: string;
      published: string;
      stale: boolean;
      source: string;
    }
  >;
};

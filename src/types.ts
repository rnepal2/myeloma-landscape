export type Trial = {
  nctId: string;
  title: string;
  status: string;
  phases: string[];
  sponsor: string;
  sponsorClass: string;
  collaborators: string[];
  interventions: {
    name: string;
    canonicalName: string;
    type: string;
    target?: string;
    modality?: string;
  }[];
  conditions: string[];
  startDate?: string;
  primaryCompletionDate?: string;
  completionDate?: string;
  enrollment?: number;
  studyType: string;
  hasResults: boolean;
  locations: { city?: string; state?: string; country?: string }[];
  countries: string[];
  briefSummary?: string;
  firstPosted?: string;
  lastUpdated?: string;
  setting: string;
  sourceUrl: string;
};

export type Asset = {
  id: string;
  name: string;
  normalized?: boolean;
  aliases: string[];
  target: string;
  modality: string;
  trialCount: number;
  activeTrialCount: number;
  recruitingTrialCount: number;
  highestPhase: string;
  sponsors: string[];
  settings: string[];
  statusCounts: Record<string, number>;
  trialIds: string[];
};

export type Summary = {
  generatedAt: string;
  sourceRetrievedAt: string;
  datasetVersion: string;
  trialCount: number;
  activeTrialCount: number;
  recruitingTrialCount: number;
  phase23ActiveCount: number;
  assetCount: number;
  sponsorCount: number;
  resultsTrialCount: number;
  countsByPhase: { name: string; value: number }[];
  countsByStatus: { name: string; value: number }[];
  countsByTarget: { name: string; value: number }[];
  countsByModality: { name: string; value: number }[];
  topSponsors: { name: string; value: number }[];
  upcomingMilestones: {
    nctId: string;
    title: string;
    date: string;
    phase: string;
    sponsor: string;
  }[];
  methodology: { query: string; scope: string; source: string };
};

export type ChangeEvent = {
  id: string;
  type: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  date: string;
  nctId?: string;
  sourceUrl: string;
  observedAt: string;
  changes?: {
    field: string;
    before: string | boolean | null;
    after: string | boolean | null;
  }[];
};

export type RegulatoryEvent = {
  id: string;
  date: string;
  asset: string;
  title: string;
  detail: string;
  target: string;
  eventType: string;
  sourceUrl: string;
};

export type Publication = {
  pmid: string;
  published?: string;
  ncts?: string[];
  title: string;
  date: string;
  journal: string;
  authors: string[];
  doi?: string;
  linkedAssets: string[];
  linkedTargets: string[];
  sourceUrl: string;
};

export type Evidence = {
  currentFiscalYear: number;
  generatedAt: string;
  query: string;
  totalCount: number;
  sampleSize: number;
  countsByYear: { name: string; value: number }[];
  targetMomentum: { name: string; value: number }[];
  targetCountWindow: string;
  topJournals: { name: string; value: number }[];
  publications: Publication[];
  grantCount: number;
  grants: {
    id: string;
    title: string;
    organization: string;
    projectNumber?: string;
    fiscalYear: number;
    awardAmount: number;
    awardDate: string;
    principalInvestigators: string[];
    sourceUrl: string;
  }[];
  grantAwardsByYear: { name: string; value: number }[];
  methodology: string;
};

export type MarketContext = {
  generatedAt: string;
  emaSourceUpdatedAt?: string;
  shortageSourceUpdatedAt?: string;
  methodology: string;
  dailyMedLabels: {
    asset: string;
    title: string;
    publishedDate: string;
    version: number;
    setId: string;
    sourceUrl: string;
  }[];
  emaMedicines: {
    name: string;
    activeSubstance: string;
    status: string;
    lastUpdated: string;
    holder?: string;
    orphan: boolean;
    conditional: boolean;
    advancedTherapy: boolean;
    sourceUrl: string;
  }[];
  shortages: {
    asset: string;
    genericName: string;
    availability: string;
    company: string;
    dosageForm?: string;
    updatedDate: string;
    reason?: string;
    presentation?: string;
    sourceUrl: string;
  }[];
};

export type StrategicIntelligence = {
  generatedAt: string;
  targetLandscape: {
    target: string;
    activeTrials: number;
    recruitingTrials: number;
    phase3Trials: number;
    activeAssets: number;
    sponsors: number;
    recentPublications: number | null;
    recentGrants: number;
  }[];
  modalityLandscape: {
    modality: string;
    activeTrials: number;
    activeAssets: number;
    sponsors: number;
  }[];
  topSponsors: {
    name: string;
    sponsorClass: string;
    activeTrials: number;
    share: number;
  }[];
  industrySponsors: {
    name: string;
    sponsorClass: string;
    activeTrials: number;
    share: number;
  }[];
  institutionSponsors: {
    name: string;
    sponsorClass: string;
    activeTrials: number;
    share: number;
  }[];
  top5SponsorShare: number;
  geographicFootprint: { country: string; activeTrials: number }[];
  lateStageMilestones: {
    nctId: string;
    title: string;
    date: string;
    phase: string;
    sponsor: string;
  }[];
  landscapeMeasures: {
    id: string;
    theme: string;
    metric: string;
    title: string;
    detail: string;
    tone: string;
  }[];
  methodology: string;
};

export type SourceManifest = {
  generatedAt: string;
  sources: {
    id: string;
    name: string;
    status: "current" | "fallback";
    attemptedAt: string;
    lastSuccessAt: string | null;
    message?: string;
  }[];
};

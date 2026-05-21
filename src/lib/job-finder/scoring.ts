import { createHash } from "node:crypto";
import type { SearchFilters, UserPreferences, WorkplaceModel } from "@/lib/types";
import type { NormalizedJobRecord } from "./connectors";

export interface RetrievalMatch {
  matched: boolean;
  titleHit: boolean;
  descriptionHit: boolean;
  keywordHits: string[];
  retrievalReason: string;
}

export interface DeterministicScoreResult {
  eligibilityScore: number;
  fitScore: number;
  opportunityScore: number;
  finalScore: number;
  grade: "A" | "B" | "C";
  rationale: string[];
}

export function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function tokenize(values: string[]): string[] {
  return values
    .flatMap((value) => normalizeText(value).split(" "))
    .filter(Boolean);
}

function overlap(values: string[], against: string[]): number {
  if (values.length === 0 || against.length === 0) return 0;
  const target = new Set(tokenize(against));
  return values.flatMap((value) => normalizeText(value).split(" ")).filter((token) => target.has(token)).length;
}

function titleOverlapScore(jobTitle: string, targetTitles: string[]): number {
  if (targetTitles.length === 0) return 25;

  const normalizedJobTitle = normalizeText(jobTitle);
  const titleTokens = new Set(tokenize(targetTitles));
  const hitCount = normalizedJobTitle
    .split(" ")
    .filter((token) => titleTokens.has(token)).length;

  if (targetTitles.some((title) => normalizedJobTitle.includes(normalizeText(title)))) return 45;
  return Math.min(35, hitCount * 10);
}

function locationScore(location: string, desiredLocations: string[]): number {
  if (desiredLocations.length === 0) return 20;
  const normalizedLocation = normalizeText(location);
  if (normalizedLocation === "remote" && desiredLocations.some((item) => normalizeText(item) === "remote")) {
    return 25;
  }

  if (desiredLocations.some((item) => normalizedLocation.includes(normalizeText(item)))) {
    return 25;
  }

  return 0;
}

function workplaceScore(jobWorkplace: WorkplaceModel, workplaceTypes: WorkplaceModel[]): number {
  if (workplaceTypes.length === 0) return 20;
  return workplaceTypes.includes(jobWorkplace) ? 20 : 0;
}

function salaryScore(
  compensationMin: number | undefined,
  compensationMax: number | undefined,
  salaryRange: SearchFilters["salaryRange"]
): number {
  if (!salaryRange || !compensationMax) return 10;
  if (compensationMax >= salaryRange.min) return 10;
  if (compensationMin && compensationMin >= salaryRange.min) return 8;
  return 0;
}

export function computeCanonicalHash(job: NormalizedJobRecord): string {
  return createHash("sha256")
    .update([normalizeText(job.company), normalizeText(job.title), normalizeText(job.location)].join("|"))
    .digest("hex");
}

export function coerceSearchFilters(value: unknown, fallbackTitles: string[] = []): SearchFilters {
  const raw = (value ?? {}) as Partial<SearchFilters> & { jobTitles?: string[] };
  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords.filter((item): item is string => typeof item === "string")
    : Array.isArray(raw.jobTitles)
      ? raw.jobTitles.filter((item): item is string => typeof item === "string")
      : fallbackTitles;

  return {
    keywords,
    locations: Array.isArray(raw.locations) ? raw.locations.filter((item): item is string => typeof item === "string") : [],
    workplaceTypes: Array.isArray(raw.workplaceTypes)
      ? raw.workplaceTypes.filter((item): item is WorkplaceModel => ["remote", "hybrid", "onsite"].includes(String(item)))
      : [],
    salaryRange: raw.salaryRange,
    industries: Array.isArray(raw.industries) ? raw.industries.filter((item): item is string => typeof item === "string") : [],
    excludedCompanies: Array.isArray(raw.excludedCompanies)
      ? raw.excludedCompanies.filter((item): item is string => typeof item === "string")
      : [],
    visaRequired: Boolean(raw.visaRequired),
  };
}

export function matchAlertKeywords(job: NormalizedJobRecord, filters: SearchFilters): RetrievalMatch | null {
  if ((filters.excludedCompanies ?? []).some((company) => normalizeText(job.company) === normalizeText(company))) {
    return null;
  }

  const keywords = filters.keywords;
  if (keywords.length === 0) {
    return {
      matched: true,
      titleHit: false,
      descriptionHit: false,
      keywordHits: [],
      retrievalReason: "No keywords configured, so the job was included for this alert.",
    };
  }

  const title = normalizeText(job.title);
  const description = normalizeText(job.descriptionRaw);
  const keywordHits = Array.from(
    new Set(
      keywords.filter((keyword) => {
        const normalizedKeyword = normalizeText(keyword);
        return normalizedKeyword.length > 0 && (title.includes(normalizedKeyword) || description.includes(normalizedKeyword));
      })
    )
  );

  if (keywordHits.length === 0) return null;

  const titleHit = keywordHits.some((keyword) => title.includes(normalizeText(keyword)));
  const descriptionHit = keywordHits.some((keyword) => description.includes(normalizeText(keyword)));

  return {
    matched: true,
    titleHit,
    descriptionHit,
    keywordHits,
    retrievalReason: titleHit
      ? `Matched alert keyword${keywordHits.length > 1 ? "s" : ""} in the title: ${keywordHits.join(", ")}.`
      : `Matched alert keyword${keywordHits.length > 1 ? "s" : ""} in the description: ${keywordHits.join(", ")}.`,
  };
}

export function scoreRelatedJob(
  job: NormalizedJobRecord,
  filters: SearchFilters,
  profile: UserPreferences,
  retrieval: RetrievalMatch
): DeterministicScoreResult {
  const titleScore = titleOverlapScore(job.title, filters.keywords.length > 0 ? filters.keywords : profile.targetTitles);
  const locationAlignment = locationScore(job.location, filters.locations);
  const workplaceAlignment = workplaceScore(job.workplaceType, filters.workplaceTypes);
  const salaryAlignment = salaryScore(job.compensationMin, job.compensationMax, filters.salaryRange);
  const eligibilityScore = Math.min(100, titleScore + locationAlignment + workplaceAlignment + salaryAlignment + (retrieval.titleHit ? 10 : 0));

  const industryHits = overlap(job.tags, filters.industries ?? []);
  const profileHits = overlap(job.tags, profile.industries);
  const titleFit = titleOverlapScore(job.title, profile.targetTitles);
  const fitScore = Math.min(100, 20 + titleFit + industryHits * 10 + profileHits * 6 + retrieval.keywordHits.length * 5);

  const freshnessDays = job.postedAt
    ? Math.max(0, Math.floor((Date.now() - new Date(job.postedAt).getTime()) / 86400000))
    : 7;
  const freshnessScore = freshnessDays <= 2 ? 35 : freshnessDays <= 7 ? 25 : 10;
  const remoteBoost = job.workplaceType === "remote" && profile.workplaceModels.includes("remote") ? 15 : 0;
  const payTransparency = job.compensationMin || job.compensationMax ? 15 : 5;
  const sourceQuality = job.sourceType === "greenhouse" || job.sourceType === "workable" ? 20 : 15;
  const opportunityScore = Math.min(100, freshnessScore + remoteBoost + payTransparency + sourceQuality);

  const finalScore = Math.round(eligibilityScore * 0.35 + fitScore * 0.35 + opportunityScore * 0.3);
  const grade = finalScore >= 80 ? "A" : finalScore >= 60 ? "B" : "C";

  const rationale: string[] = [];
  if (retrieval.titleHit) rationale.push("Alert keyword matched directly in the job title.");
  if (retrieval.descriptionHit && !retrieval.titleHit) rationale.push("Alert keyword matched in the job description.");
  if (industryHits > 0 || profileHits > 0) rationale.push("Industry and tag overlap match your saved preferences.");
  if (job.workplaceType === "remote") rationale.push("Remote flexibility matches your profile.");
  if ((job.compensationMax ?? 0) >= (filters.salaryRange?.min ?? 0) && filters.salaryRange?.min) {
    rationale.push("Compensation clears your salary floor.");
  }
  if (freshnessDays <= 2) rationale.push("This posting is fresh and worth quick action.");
  if (rationale.length === 0) rationale.push("The role is related to your alert and passed the shortlist ranking pass.");

  return {
    eligibilityScore,
    fitScore,
    opportunityScore,
    finalScore,
    grade,
    rationale,
  };
}

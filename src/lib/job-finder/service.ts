
import { createHash } from "node:crypto";
import path from "node:path";
import {
  ArtifactType,
  ApplicationStage,
  MatchStatus,
  Prisma,
  ResumeStatus,
  RunStatus,
  RunTriggerType,
  SourceType,
  TailoringStatus,
  WorkerJobStatus,
  WorkerJobType,
  WorkplaceModel,
  type AlertJob as PrismaAlertJob,
  type Application as PrismaApplication,
  type ApplicationPackage as PrismaApplicationPackage,
  type CandidateProfile,
  type GeneratedArtifact as PrismaGeneratedArtifact,
  type Job as PrismaJob,
  type JobMatch as PrismaJobMatch,
  type JobOccurrence as PrismaJobOccurrence,
  type PackageFeedback as PrismaPackageFeedback,
  type Resume as PrismaResume,
  type SavedSearch as PrismaSavedSearch,
  type SearchRun as PrismaSearchRun,
  type WorkerJob as PrismaWorkerJob,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import type {
  Application,
  ApplicationDetail,
  CandidateProfilePayload,
  Job,
  JobDetail,
  JobListSort,
  PackageRevisionPayload,
  ResumeRecord,
  SavedSearch,
  SavedSearchFormData,
  SearchFilters,
  SearchRun,
  TailoredCoverLetterDraft,
  TailoredResumeDraft,
  TrackerMetrics,
  UserPreferences,
} from "@/lib/types";
import type { NormalizedJobRecord } from "./connectors";
import { fetchAggregatorJobs } from "./aggregators";
import { coerceSearchFilters, computeCanonicalHash, matchAlertKeywords, scoreRelatedJob, type DeterministicScoreResult, type RetrievalMatch } from "./scoring";
import { extractResumeText, generateTailoredPackage, parseResumeToStructuredData, rankJobWithResume, type ParsedResume } from "./ai";
import { renderCoverLetterPdf, renderResumePdf } from "./pdf";
import { getStorageProvider } from "./storage";

const DEFAULT_USER_EMAIL = "local-user@jobfinder.dev";
const DEFAULT_SOURCES = ["greenhouse", "ashby", "smartrecruiters", "workable"] as const;
const MAX_AI_RANKINGS_PER_RUN = 100;
const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024;

let workerKickScheduled = false;

type AlertJobRecord = PrismaAlertJob & {
  job: PrismaJob & {
    occurrences: PrismaJobOccurrence[];
    applications: Array<
      PrismaApplication & {
        resume: PrismaResume | null;
        currentPackage: (PrismaApplicationPackage & { artifacts: PrismaGeneratedArtifact[] }) | null;
      }
    >;
  };
  savedSearch: PrismaSavedSearch & { resume: PrismaResume | null };
  jobMatch: PrismaJobMatch | null;
};

type ApplicationRecord = PrismaApplication & {
  resume: PrismaResume | null;
  currentPackage: (PrismaApplicationPackage & { artifacts: PrismaGeneratedArtifact[] }) | null;
  feedback: PrismaPackageFeedback[];
};

function toWorkplaceEnum(value?: string | null): WorkplaceModel | null {
  if (!value) return null;
  return value.toUpperCase() as WorkplaceModel;
}

function fromWorkplaceEnum(value?: WorkplaceModel | null): "remote" | "hybrid" | "onsite" {
  return (value?.toLowerCase() as "remote" | "hybrid" | "onsite") ?? "remote";
}

function fromSourceEnum(value?: SourceType | null): "greenhouse" | "ashby" | "smartrecruiters" | "workable" {
  return (value?.toLowerCase() as "greenhouse" | "ashby" | "smartrecruiters" | "workable") ?? "greenhouse";
}

function toSourceEnum(value: string): SourceType {
  return value.toUpperCase() as SourceType;
}

function toRunStatus(value?: RunStatus | null): SearchRun["status"] | undefined {
  return value?.toLowerCase() as SearchRun["status"] | undefined;
}

function toResumeStatus(value?: ResumeStatus | null): ResumeRecord["status"] | null {
  return (value?.toLowerCase() as ResumeRecord["status"] | null) ?? null;
}

function buildStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function companyLogo(company: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(company)}&background=eceef0&color=191c1e&size=48&bold=true`;
}

function complexityFromSource(source: Job["source"]): Job["complexity"] {
  if (source === "greenhouse" || source === "workable") return "low";
  if (source === "ashby") return "medium";
  return "high";
}

function filtersToTags(filters: SearchFilters): string[] {
  return Array.from(
    new Set([
      ...filters.keywords.slice(0, 2),
      ...filters.locations.slice(0, 1),
      ...(filters.industries ?? []).slice(0, 2),
    ].filter(Boolean))
  );
}

function defaultUserPreferences(): UserPreferences {
  return {
    targetTitles: [],
    locations: [],
    workplaceModels: ["remote"],
    salaryRange: undefined,
    visaRequired: false,
    excludedCompanies: [],
    industries: [],
  };
}

function toUserPreferences(profile: CandidateProfile): UserPreferences {
  return {
    targetTitles: profile.targetTitles as string[],
    locations: profile.preferredLocations as string[],
    workplaceModels: profile.workplaceTypes as ("remote" | "hybrid" | "onsite")[],
    salaryRange:
      profile.salaryMin && profile.salaryMax
        ? { min: profile.salaryMin, max: profile.salaryMax }
        : undefined,
    visaRequired: profile.visaRequired,
    excludedCompanies: profile.excludedCompanies as string[],
    industries: profile.industries as string[],
  };
}

function toSavedSearchStatus(savedSearch: PrismaSavedSearch): SavedSearch["status"] {
  if (!savedSearch.enabled) return "paused";
  if (savedSearch.latestRunStatus === RunStatus.RUNNING || savedSearch.latestRunStatus === RunStatus.PENDING) {
    return "running";
  }
  if (savedSearch.latestRunStatus === RunStatus.FAILED) return "failed";
  if (!savedSearch.lastRunAt) return "learning";
  return "stable";
}

function toSearchRunView(run: PrismaSearchRun): SearchRun {
  return {
    id: run.id,
    savedSearchId: run.savedSearchId,
    triggerType: run.triggerType.toLowerCase() as SearchRun["triggerType"],
    status: run.status.toLowerCase() as SearchRun["status"],
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    stats: (run.stats as SearchRun["stats"]) ?? null,
    errorText: run.errorText ?? null,
  };
}

function toResumeView(resume: PrismaResume): ResumeRecord {
  return {
    id: resume.id,
    name: resume.name,
    originalFilename: resume.originalFilename,
    mimeType: resume.mimeType,
    sizeBytes: resume.sizeBytes,
    isDefault: resume.isDefault,
    status: toResumeStatus(resume.status) ?? "queued",
    parsedAt: resume.parsedAt?.toISOString() ?? null,
    errorText: resume.errorText ?? null,
    createdAt: resume.createdAt.toISOString(),
    updatedAt: resume.updatedAt.toISOString(),
    parsedJson: (resume.parsedJson as ResumeRecord["parsedJson"]) ?? null,
  };
}

function toTailoringStatus(value?: TailoringStatus | null): Application["tailoringStatus"] {
  return (value?.toLowerCase() as Application["tailoringStatus"]) ?? "queued";
}

function artifactTypeLabel(type: ArtifactType) {
  switch (type) {
    case ArtifactType.RESUME_SOURCE:
      return "Resume draft";
    case ArtifactType.COVER_LETTER_SOURCE:
      return "Cover letter draft";
    case ArtifactType.RESUME_PDF:
      return "Resume PDF";
    case ArtifactType.COVER_LETTER_PDF:
      return "Cover letter PDF";
    default:
      return "Artifact";
  }
}

function toGeneratedArtifactView(artifact: PrismaGeneratedArtifact) {
  return {
    id: artifact.id,
    type: artifact.type.toLowerCase() as "resume_source" | "cover_letter_source" | "resume_pdf" | "cover_letter_pdf",
    label: artifact.label || artifactTypeLabel(artifact.type),
    mimeType: artifact.mimeType,
    textContent: artifact.textContent ?? null,
    createdAt: artifact.createdAt.toISOString(),
  };
}

function toApplicationPackageView(pkg: (PrismaApplicationPackage & { artifacts: PrismaGeneratedArtifact[] }) | null): Application["package"] {
  if (!pkg) return null;
  return {
    id: pkg.id,
    status: toTailoringStatus(pkg.status),
    approvedAt: pkg.approvedAt?.toISOString() ?? null,
    updatedAt: pkg.updatedAt.toISOString(),
    resumeSource: (pkg.resumeSource as TailoredResumeDraft | null) ?? null,
    coverLetterSource: (pkg.coverLetterSource as TailoredCoverLetterDraft | null) ?? null,
    artifacts: pkg.artifacts
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .map((artifact) => ({
        ...toGeneratedArtifactView(artifact),
        type: artifact.type.toLowerCase() as "resume_source" | "cover_letter_source" | "resume_pdf" | "cover_letter_pdf",
      })),
  };
}

function toJobMatchStatus(record: AlertJobRecord): Job["matchStatus"] {
  if (record.jobMatch?.matchStatus === MatchStatus.READY) return "ready";
  if (record.jobMatch?.matchStatus === MatchStatus.FAILED) return "failed";
  if (record.jobMatch?.matchStatus === MatchStatus.PENDING) return "pending";
  if (record.jobMatch?.matchStatus === MatchStatus.SKIPPED) {
    if (!record.savedSearch.resumeId) return "resume_needed";
    const resumeStatus = toResumeStatus(record.savedSearch.resume?.status);
    if (resumeStatus === "parse_failed") return "parse_failed";
    return "resume_needed";
  }
  if (!record.savedSearch.resumeId) return "resume_needed";
  const resumeStatus = toResumeStatus(record.savedSearch.resume?.status);
  if (resumeStatus === "parse_failed") return "parse_failed";
  if (resumeStatus === "parsing" || resumeStatus === "queued") return "pending";
  return "resume_needed";
}

function toJobView(record: AlertJobRecord): Job {
  const source = fromSourceEnum(record.job.occurrences[0]?.sourceType);
  const tags = buildStringArray(record.job.tags);
  const rationale = buildStringArray(record.jobMatch?.rationale);
  const application = record.job.applications[0] ?? null;
  const scoreBreakdown = record.jobMatch
    ? {
        eligibilityScore: record.jobMatch.eligibilityScore,
        fitScore: record.jobMatch.fitScore,
        opportunityScore: record.jobMatch.opportunityScore,
        finalScore: record.jobMatch.finalScore,
        grade: record.jobMatch.grade as "A" | "B" | "C",
      }
    : null;

  return {
    id: record.job.id,
    title: record.job.title,
    company: record.job.company,
    location: record.job.location,
    workplaceType: fromWorkplaceEnum(record.job.remoteType),
    fitScore: Math.round(record.jobMatch?.aiMatchScore ?? 0),
    aiMatchScore: record.jobMatch?.aiMatchScore ?? null,
    matchStatus: toJobMatchStatus(record),
    recommended: Boolean(record.jobMatch?.recommended),
    complexity: complexityFromSource(source),
    matchReason: record.jobMatch?.summary ?? rationale[0] ?? record.retrievalReason,
    retrievalReason: record.retrievalReason,
    keywordHits: buildStringArray(record.keywordHits),
    companyLogo: companyLogo(record.job.company),
    saved: Boolean(record.savedAt),
    dismissed: Boolean(record.dismissedAt),
    source,
    tags,
    postedDate: record.job.postedAt?.toISOString() ?? null,
    grade: (record.jobMatch?.grade as Job["grade"]) ?? null,
    scoreBreakdown,
    applyUrl: record.job.applyUrl,
    alertId: record.savedSearchId,
    alertTitle: record.savedSearch.title,
    alertResumeName: record.savedSearch.resume?.name ?? null,
    applicationId: application?.id ?? null,
    applicationStage: application ? fromApplicationStage(application.status) : null,
    tailoringStatus: application ? toTailoringStatus(application.tailoringStatus) : null,
  };
}

function toNormalizedJob(job: PrismaJob & { occurrences?: PrismaJobOccurrence[] }): NormalizedJobRecord {
  return {
    externalJobId: job.occurrences?.[0]?.externalJobId ?? job.id,
    sourceType: fromSourceEnum(job.occurrences?.[0]?.sourceType),
    sourceCatalogId: job.occurrences?.[0]?.sourceCatalogId ?? "persisted",
    company: job.company,
    title: job.title,
    location: job.location,
    workplaceType: fromWorkplaceEnum(job.remoteType),
    employmentType: job.employmentType ?? "full-time",
    descriptionRaw: job.descriptionRaw,
    responsibilities: buildStringArray(job.responsibilities),
    requirements: buildStringArray(job.requirements),
    preferredQualifications: buildStringArray(job.preferredQualifications),
    benefits: buildStringArray(job.benefits),
    techStack: buildStringArray(job.techStack),
    tags: buildStringArray(job.tags),
    department: job.department ?? undefined,
    team: job.team ?? undefined,
    compensationMin: job.compensationMin ?? undefined,
    compensationMax: job.compensationMax ?? undefined,
    applyUrl: job.applyUrl,
    postedAt: job.postedAt?.toISOString(),
    payload: job.occurrences?.[0]?.payload ?? {},
    sourceMetadata: (job.sourceMetadata as Record<string, unknown> | undefined) ?? undefined,
  };
}

function queueWorkerKick() {
  if (process.env.JOB_WORKER_AUTORUN === "false" || workerKickScheduled) return;
  workerKickScheduled = true;
  void (async () => {
    try {
      for (let pass = 0; pass < 6; pass += 1) {
        const processed = await processDueWorkerJobs({ limit: 10 });
        if (processed === 0) break;
      }
    } catch (error) {
      logger.error("Worker kick failed", { error: String(error) });
    } finally {
      workerKickScheduled = false;
    }
  })();
}

async function createWorkerJob(type: WorkerJobType, payload: Prisma.InputJsonValue, availableAt = new Date()) {
  await prisma.workerJob.create({
    data: {
      type,
      payload,
      availableAt,
    },
  });
  queueWorkerKick();
}

async function markStaleJobsInactive(sourceCatalogIds: string[], activeExternalIds: Map<string, Set<string>>) {
  const occurrences = await prisma.jobOccurrence.findMany({
    where: { sourceCatalogId: { in: sourceCatalogIds } },
  });

  const staleJobIds = new Set<string>();
  for (const occurrence of occurrences) {
    const activeIds = activeExternalIds.get(occurrence.sourceCatalogId);
    if (!activeIds?.has(occurrence.externalJobId)) {
      staleJobIds.add(occurrence.jobId);
    }
  }

  if (staleJobIds.size === 0) return;

  for (const jobId of staleJobIds) {
    const activeOccurrence = occurrences.some((occurrence) => {
      if (occurrence.jobId !== jobId) return false;
      return activeExternalIds.get(occurrence.sourceCatalogId)?.has(occurrence.externalJobId);
    });

    if (!activeOccurrence) {
      await prisma.job.update({ where: { id: jobId }, data: { status: "inactive" } });
    }
  }
}

async function upsertJob(job: NormalizedJobRecord) {
  const canonicalHash = computeCanonicalHash(job);

  const savedJob = await prisma.job.upsert({
    where: { canonicalHash },
    update: {
      company: job.company,
      title: job.title,
      location: job.location,
      remoteType: toWorkplaceEnum(job.workplaceType),
      employmentType: job.employmentType,
      descriptionRaw: job.descriptionRaw,
      responsibilities: job.responsibilities as unknown as Prisma.InputJsonValue,
      requirements: job.requirements as unknown as Prisma.InputJsonValue,
      preferredQualifications: job.preferredQualifications as unknown as Prisma.InputJsonValue,
      benefits: job.benefits as unknown as Prisma.InputJsonValue,
      techStack: job.techStack as unknown as Prisma.InputJsonValue,
      tags: job.tags as unknown as Prisma.InputJsonValue,
      department: job.department,
      team: job.team,
      sourceMetadata: (job.sourceMetadata ?? {}) as Prisma.InputJsonValue,
      compensationMin: job.compensationMin,
      compensationMax: job.compensationMax,
      applyUrl: job.applyUrl,
      postedAt: job.postedAt ? new Date(job.postedAt) : undefined,
      status: "active",
    },
    create: {
      canonicalHash,
      company: job.company,
      title: job.title,
      location: job.location,
      remoteType: toWorkplaceEnum(job.workplaceType),
      employmentType: job.employmentType,
      descriptionRaw: job.descriptionRaw,
      responsibilities: job.responsibilities as unknown as Prisma.InputJsonValue,
      requirements: job.requirements as unknown as Prisma.InputJsonValue,
      preferredQualifications: job.preferredQualifications as unknown as Prisma.InputJsonValue,
      benefits: job.benefits as unknown as Prisma.InputJsonValue,
      techStack: job.techStack as unknown as Prisma.InputJsonValue,
      tags: job.tags as unknown as Prisma.InputJsonValue,
      department: job.department,
      team: job.team,
      sourceMetadata: (job.sourceMetadata ?? {}) as Prisma.InputJsonValue,
      compensationMin: job.compensationMin,
      compensationMax: job.compensationMax,
      applyUrl: job.applyUrl,
      postedAt: job.postedAt ? new Date(job.postedAt) : undefined,
      status: "active",
    },
  });

  await prisma.jobOccurrence.upsert({
    where: {
      sourceCatalogId_externalJobId: {
        sourceCatalogId: job.sourceCatalogId,
        externalJobId: job.externalJobId,
      },
    },
    update: {
      jobId: savedJob.id,
      sourceType: toSourceEnum(job.sourceType),
      applyUrl: job.applyUrl,
      payload: job.payload as Prisma.InputJsonValue,
      fetchedAt: new Date(),
    },
    create: {
      jobId: savedJob.id,
      sourceCatalogId: job.sourceCatalogId,
      sourceType: toSourceEnum(job.sourceType),
      externalJobId: job.externalJobId,
      applyUrl: job.applyUrl,
      payload: job.payload as Prisma.InputJsonValue,
    },
  });

  return savedJob;
}

async function getOrCreateUserPreferences(userId: string): Promise<UserPreferences> {
  const profile = await prisma.candidateProfile.findUnique({ where: { userId } });
  return profile ? toUserPreferences(profile) : defaultUserPreferences();
}

async function resolveSearchResume(savedSearch: PrismaSavedSearch, userId: string): Promise<PrismaResume | null> {
  if (savedSearch.resumeId) {
    return prisma.resume.findUnique({ where: { id: savedSearch.resumeId } });
  }

  return prisma.resume.findFirst({
    where: { userId, isDefault: true },
    orderBy: [{ updatedAt: "desc" }],
  });
}

async function finalizeSearchRun(savedSearch: PrismaSavedSearch, runId: string, updates: { status: RunStatus; stats: SearchRun["stats"]; errorText?: string | null; newMatchesCount?: number; }) {
  const finishedAt = new Date();
  await prisma.searchRun.update({
    where: { id: runId },
    data: {
      status: updates.status,
      finishedAt,
      stats: updates.stats as unknown as Prisma.InputJsonValue,
      errorText: updates.errorText ?? null,
    },
  });

  await prisma.savedSearch.update({
    where: { id: savedSearch.id },
    data: {
      lastRunAt: updates.status === RunStatus.SUCCEEDED ? finishedAt : savedSearch.lastRunAt,
      nextRunAt:
        updates.status === RunStatus.SUCCEEDED
          ? new Date(finishedAt.getTime() + savedSearch.scheduleHours * 60 * 60 * 1000)
          : savedSearch.nextRunAt,
      latestRunStatus: updates.status,
      latestRunId: runId,
      newMatchesCount: updates.newMatchesCount ?? savedSearch.newMatchesCount,
    },
  });
}

async function processResumeParseJob(job: PrismaWorkerJob) {
  const payload = job.payload as { resumeId: string };
  const resume = await prisma.resume.findUnique({ where: { id: payload.resumeId } });
  if (!resume) return;

  const parseRun = await prisma.resumeParseRun.create({
    data: {
      resumeId: resume.id,
      status: RunStatus.RUNNING,
      model: process.env.OPENAI_RESUME_MODEL ?? (process.env.OPENAI_API_KEY ? "gpt-5-mini" : "heuristic-resume-parser"),
    },
  });

  await prisma.resume.update({ where: { id: resume.id }, data: { status: ResumeStatus.PARSING, errorText: null } });

  try {
    const buffer = await getStorageProvider().getObject(resume.storageKey);
    const parsedText = await extractResumeText(buffer);
    const structured = await parseResumeToStructuredData(parsedText);

    await prisma.resumeParseRun.update({
      where: { id: parseRun.id },
      data: {
        status: RunStatus.SUCCEEDED,
        finishedAt: new Date(),
        model: structured.model,
        parsedText,
        parsedJson: structured.data as unknown as Prisma.InputJsonValue,
      },
    });

    await prisma.resume.update({
      where: { id: resume.id },
      data: {
        status: ResumeStatus.READY,
        parsedText,
        parsedJson: structured.data as unknown as Prisma.InputJsonValue,
        parsedAt: new Date(),
        errorText: null,
      },
    });
  } catch (error) {
    const errorText = error instanceof Error ? error.message : String(error);
    await prisma.resumeParseRun.update({
      where: { id: parseRun.id },
      data: {
        status: RunStatus.FAILED,
        finishedAt: new Date(),
        errorText,
      },
    });
    await prisma.resume.update({
      where: { id: resume.id },
      data: { status: ResumeStatus.PARSE_FAILED, errorText },
    });
  }
}

async function processSearchRunJob(workerJob: PrismaWorkerJob) {
  const payload = workerJob.payload as { searchRunId: string };
  const run = await prisma.searchRun.findUnique({
    where: { id: payload.searchRunId },
    include: { savedSearch: true },
  });
  if (!run) return;

  const savedSearch = run.savedSearch;
  const user = await getDefaultUser();
  const preferences = await getOrCreateUserPreferences(user.id);
  const filters = coerceSearchFilters(savedSearch.filters, preferences.targetTitles);
  const resume = await resolveSearchResume(savedSearch, user.id);

  await prisma.searchRun.update({ where: { id: run.id }, data: { status: RunStatus.RUNNING } });
  await prisma.savedSearch.update({ where: { id: savedSearch.id }, data: { latestRunStatus: RunStatus.RUNNING, latestRunId: run.id } });

  // Resolve SourceCatalog DB IDs for aggregator entries (needed for JobOccurrence FK)
  const aggregatorCatalogs = await prisma.sourceCatalog.findMany({
    where: { companyName: { in: ["JSearch Aggregator", "Adzuna Aggregator"] } },
  });
  const catalogIdBySlug = new Map(aggregatorCatalogs.map((c) => [c.sourceType.toLowerCase(), c.id]));

  const rawJobs = await fetchAggregatorJobs(filters);
  // Remap virtual sourceCatalogId slugs to real DB IDs
  const allJobs = rawJobs.map((job) => {
    const realId = catalogIdBySlug.get(job.sourceType);
    return realId ? { ...job, sourceCatalogId: realId } : job;
  });

  const seenCanonicalHashes = new Set<string>();
  let processedJobs = 0;
  let relatedJobs = 0;
  let newMatches = 0;
  let dedupedJobs = 0;
  const shortlist: Array<{ alertJobId: string; jobId: string; deterministic: DeterministicScoreResult; retrieval: RetrievalMatch }> = [];

  processedJobs = allJobs.length;

  for (const job of allJobs) {
    const canonicalHash = computeCanonicalHash(job);
    if (seenCanonicalHashes.has(canonicalHash)) {
      dedupedJobs += 1;
      continue;
    }
    seenCanonicalHashes.add(canonicalHash);

    const persistedJob = await upsertJob(job);
    const retrieval = matchAlertKeywords(job, filters);
    if (!retrieval) continue;

    relatedJobs += 1;
    const existingAlertJob = await prisma.alertJob.findUnique({
      where: {
        userId_jobId_savedSearchId: {
          userId: user.id,
          jobId: persistedJob.id,
          savedSearchId: savedSearch.id,
        },
      },
    });
    if (!existingAlertJob) newMatches += 1;

    const alertJob = await prisma.alertJob.upsert({
      where: {
        userId_jobId_savedSearchId: {
          userId: user.id,
          jobId: persistedJob.id,
          savedSearchId: savedSearch.id,
        },
      },
      update: {
        retrievalReason: retrieval.retrievalReason,
        keywordHits: retrieval.keywordHits as unknown as Prisma.InputJsonValue,
        titleHit: retrieval.titleHit,
        descriptionHit: retrieval.descriptionHit,
        lastSeenAt: new Date(),
      },
      create: {
        userId: user.id,
        savedSearchId: savedSearch.id,
        jobId: persistedJob.id,
        retrievalReason: retrieval.retrievalReason,
        keywordHits: retrieval.keywordHits as unknown as Prisma.InputJsonValue,
        titleHit: retrieval.titleHit,
        descriptionHit: retrieval.descriptionHit,
      },
    });

    const deterministic = scoreRelatedJob(job, filters, preferences, retrieval);
    shortlist.push({ alertJobId: alertJob.id, jobId: persistedJob.id, deterministic, retrieval });
  }

  const baseStats: SearchRun["stats"] = {
    processedSources: 2,
    processedJobs,
    relatedJobs,
    rankedJobs: 0,
    recommendedJobs: 0,
    newMatches,
    dedupedJobs,
    failedSources: 0,
    failedRanks: 0,
  };

  const hasReadyResume = Boolean(resume && resume.status === ResumeStatus.READY && resume.parsedJson);
  if (!hasReadyResume) {
    await prisma.jobMatch.updateMany({
      where: { savedSearchId: savedSearch.id, userId: user.id },
      data: {
        resumeId: resume?.id ?? null,
        matchStatus: MatchStatus.SKIPPED,
        aiMatchScore: null,
        confidence: null,
        summary: null,
        recommended: false,
        strengths: [] as unknown as Prisma.InputJsonValue,
        gaps: [] as unknown as Prisma.InputJsonValue,
        lastRankedAt: null,
      },
    });

    await finalizeSearchRun(savedSearch, run.id, {
      status: RunStatus.SUCCEEDED,
      stats: baseStats,
      newMatchesCount: newMatches,
    });
    return;
  }

  const rankedShortlist = [...shortlist]
    .sort((left, right) => right.deterministic.finalScore - left.deterministic.finalScore)
    .slice(0, MAX_AI_RANKINGS_PER_RUN);

  for (const item of rankedShortlist) {
    await prisma.jobMatch.upsert({
      where: {
        userId_jobId_savedSearchId: {
          userId: user.id,
          jobId: item.jobId,
          savedSearchId: savedSearch.id,
        },
      },
      update: {
        alertJobId: item.alertJobId,
        resumeId: resume?.id ?? null,
        eligibilityScore: item.deterministic.eligibilityScore,
        fitScore: item.deterministic.fitScore,
        opportunityScore: item.deterministic.opportunityScore,
        finalScore: item.deterministic.finalScore,
        grade: item.deterministic.grade,
        rationale: item.deterministic.rationale as unknown as Prisma.InputJsonValue,
        matchStatus: MatchStatus.PENDING,
        lastSeenAt: new Date(),
      },
      create: {
        userId: user.id,
        jobId: item.jobId,
        savedSearchId: savedSearch.id,
        alertJobId: item.alertJobId,
        resumeId: resume?.id ?? null,
        eligibilityScore: item.deterministic.eligibilityScore,
        fitScore: item.deterministic.fitScore,
        opportunityScore: item.deterministic.opportunityScore,
        finalScore: item.deterministic.finalScore,
        grade: item.deterministic.grade,
        rationale: item.deterministic.rationale as unknown as Prisma.InputJsonValue,
        strengths: [] as unknown as Prisma.InputJsonValue,
        gaps: [] as unknown as Prisma.InputJsonValue,
      },
    });
  }

  await prisma.searchRun.update({ where: { id: run.id }, data: { stats: baseStats as unknown as Prisma.InputJsonValue } });
  await createWorkerJob(WorkerJobType.AI_MATCH, {
    searchRunId: run.id,
    resumeId: resume?.id,
    alertJobIds: rankedShortlist.map((item) => item.alertJobId),
  });
}

async function processAiMatchJob(workerJob: PrismaWorkerJob) {
  const payload = workerJob.payload as { searchRunId: string; resumeId: string; alertJobIds: string[] };
  const run = await prisma.searchRun.findUnique({
    where: { id: payload.searchRunId },
    include: { savedSearch: true },
  });
  if (!run) return;

  const resume = await prisma.resume.findUnique({ where: { id: payload.resumeId } });
  const user = await getDefaultUser();
  const preferences = await getOrCreateUserPreferences(user.id);
  const filters = coerceSearchFilters(run.savedSearch.filters, preferences.targetTitles);
  const parsedResume = (resume?.parsedJson as ParsedResume | null) ?? null;
  if (!resume || resume.status !== ResumeStatus.READY || !parsedResume) {
    await finalizeSearchRun(run.savedSearch, run.id, {
      status: RunStatus.FAILED,
      stats: ((run.stats as SearchRun["stats"]) ?? {
        processedSources: 0,
        processedJobs: 0,
        relatedJobs: 0,
        rankedJobs: 0,
        recommendedJobs: 0,
        newMatches: 0,
        dedupedJobs: 0,
        failedSources: 0,
        failedRanks: 1,
      }),
      errorText: "Selected resume is not ready for AI ranking.",
    });
    return;
  }

  const alertJobs = await prisma.alertJob.findMany({
    where: { id: { in: payload.alertJobIds } },
    include: {
      job: {
        include: {
          occurrences: { orderBy: [{ fetchedAt: "desc" }] },
          applications: {
            where: { userId: user.id },
            orderBy: [{ updatedAt: "desc" }],
            take: 1,
            include: {
              resume: true,
              currentPackage: { include: { artifacts: true } },
            },
          },
        },
      },
      savedSearch: { include: { resume: true } },
      jobMatch: true,
    },
  });

  let recommendedJobs = 0;
  let failedRanks = 0;

  for (const alertJob of alertJobs) {
    const normalizedJob = toNormalizedJob(alertJob.job);
    const retrieval: RetrievalMatch = {
      matched: true,
      titleHit: alertJob.titleHit,
      descriptionHit: alertJob.descriptionHit,
      keywordHits: buildStringArray(alertJob.keywordHits),
      retrievalReason: alertJob.retrievalReason,
    };
    const deterministic = scoreRelatedJob(normalizedJob, filters, preferences, retrieval);

    try {
      const ranked = await rankJobWithResume({
        parsedResume,
        job: normalizedJob,
        filters,
        profile: preferences,
        deterministic,
        retrieval,
      });
      if (ranked.data.recommended) recommendedJobs += 1;

      await prisma.jobMatch.upsert({
        where: {
          userId_jobId_savedSearchId: {
            userId: user.id,
            jobId: alertJob.jobId,
            savedSearchId: alertJob.savedSearchId,
          },
        },
        update: {
          alertJobId: alertJob.id,
          resumeId: resume.id,
          eligibilityScore: deterministic.eligibilityScore,
          fitScore: deterministic.fitScore,
          opportunityScore: deterministic.opportunityScore,
          finalScore: deterministic.finalScore,
          grade: ranked.data.aiMatchScore >= 80 ? "A" : ranked.data.aiMatchScore >= 60 ? "B" : "C",
          matchStatus: MatchStatus.READY,
          aiMatchScore: ranked.data.aiMatchScore,
          confidence: ranked.data.confidence,
          strengths: ranked.data.strengths as unknown as Prisma.InputJsonValue,
          gaps: ranked.data.gaps as unknown as Prisma.InputJsonValue,
          summary: ranked.data.summary,
          recommended: ranked.data.recommended,
          rationale: deterministic.rationale as unknown as Prisma.InputJsonValue,
          lastSeenAt: new Date(),
          lastRankedAt: new Date(),
        },
        create: {
          userId: user.id,
          jobId: alertJob.jobId,
          savedSearchId: alertJob.savedSearchId,
          alertJobId: alertJob.id,
          resumeId: resume.id,
          eligibilityScore: deterministic.eligibilityScore,
          fitScore: deterministic.fitScore,
          opportunityScore: deterministic.opportunityScore,
          finalScore: deterministic.finalScore,
          grade: ranked.data.aiMatchScore >= 80 ? "A" : ranked.data.aiMatchScore >= 60 ? "B" : "C",
          matchStatus: MatchStatus.READY,
          aiMatchScore: ranked.data.aiMatchScore,
          confidence: ranked.data.confidence,
          strengths: ranked.data.strengths as unknown as Prisma.InputJsonValue,
          gaps: ranked.data.gaps as unknown as Prisma.InputJsonValue,
          summary: ranked.data.summary,
          recommended: ranked.data.recommended,
          rationale: deterministic.rationale as unknown as Prisma.InputJsonValue,
          lastRankedAt: new Date(),
        },
      });
    } catch (error) {
      failedRanks += 1;
      await prisma.jobMatch.updateMany({
        where: { userId: user.id, jobId: alertJob.jobId, savedSearchId: alertJob.savedSearchId },
        data: {
          matchStatus: MatchStatus.FAILED,
          summary: error instanceof Error ? error.message : String(error),
          aiMatchScore: null,
          confidence: null,
          recommended: false,
          lastRankedAt: new Date(),
        },
      });
    }
  }

  const priorStats = (run.stats as SearchRun["stats"]) ?? {
    processedSources: 0,
    processedJobs: 0,
    relatedJobs: 0,
    rankedJobs: 0,
    recommendedJobs: 0,
    newMatches: 0,
    dedupedJobs: 0,
    failedSources: 0,
    failedRanks: 0,
  };

  await finalizeSearchRun(run.savedSearch, run.id, {
    status: failedRanks === alertJobs.length && alertJobs.length > 0 ? RunStatus.FAILED : RunStatus.SUCCEEDED,
    stats: {
      ...priorStats,
      rankedJobs: alertJobs.length,
      recommendedJobs,
      failedRanks,
    },
    errorText: failedRanks > 0 ? `${failedRanks} AI rankings failed.` : null,
    newMatchesCount: priorStats.newMatches,
  });
}

async function resolveApplicationResume(application: PrismaApplication, userId: string) {
  if (application.resumeId) {
    return prisma.resume.findUnique({ where: { id: application.resumeId } });
  }

  if (application.jobId) {
    const relatedAlertJob = await prisma.alertJob.findFirst({
      where: { userId, jobId: application.jobId },
      include: { savedSearch: { include: { resume: true } } },
      orderBy: [{ updatedAt: "desc" }],
    });
    if (relatedAlertJob?.savedSearch.resume) {
      return relatedAlertJob.savedSearch.resume;
    }
  }

  return prisma.resume.findFirst({
    where: { userId, isDefault: true },
    orderBy: [{ updatedAt: "desc" }],
  });
}

async function upsertApplicationPackageRecord(applicationId: string) {
  return prisma.applicationPackage.upsert({
    where: { applicationId },
    update: {},
    create: { applicationId },
    include: { artifacts: true },
  });
}

async function replacePackageArtifacts(params: {
  applicationId: string;
  packageId: string;
  resume: TailoredResumeDraft;
  coverLetter: TailoredCoverLetterDraft;
}) {
  const storage = getStorageProvider();
  const existingArtifacts = await prisma.generatedArtifact.findMany({
    where: { applicationPackageId: params.packageId },
  });
  for (const artifact of existingArtifacts) {
    await storage.deleteObject(artifact.storageKey).catch(() => undefined);
  }
  await prisma.generatedArtifact.deleteMany({ where: { applicationPackageId: params.packageId } });

  const timestamp = Date.now();
  const artifacts = [
    {
      type: ArtifactType.RESUME_SOURCE,
      label: "Resume draft",
      mimeType: "application/json",
      storageKey: `applications/${params.applicationId}/${timestamp}-resume-source.json`,
      textContent: JSON.stringify(params.resume, null, 2),
      body: Buffer.from(JSON.stringify(params.resume, null, 2)),
    },
    {
      type: ArtifactType.COVER_LETTER_SOURCE,
      label: "Cover letter draft",
      mimeType: "application/json",
      storageKey: `applications/${params.applicationId}/${timestamp}-cover-letter-source.json`,
      textContent: JSON.stringify(params.coverLetter, null, 2),
      body: Buffer.from(JSON.stringify(params.coverLetter, null, 2)),
    },
    {
      type: ArtifactType.RESUME_PDF,
      label: "Resume PDF",
      mimeType: "application/pdf",
      storageKey: `applications/${params.applicationId}/${timestamp}-resume.pdf`,
      textContent: params.resume.bullets.map((bullet) => bullet.rewrite).join("\n"),
      body: renderResumePdf(params.resume),
    },
    {
      type: ArtifactType.COVER_LETTER_PDF,
      label: "Cover letter PDF",
      mimeType: "application/pdf",
      storageKey: `applications/${params.applicationId}/${timestamp}-cover-letter.pdf`,
      textContent: [params.coverLetter.opening, ...params.coverLetter.body].join("\n\n"),
      body: renderCoverLetterPdf(params.coverLetter),
    },
  ];

  for (const artifact of artifacts) {
    await storage.putObject(artifact.storageKey, artifact.body, artifact.mimeType);
    await prisma.generatedArtifact.create({
      data: {
        applicationPackageId: params.packageId,
        type: artifact.type,
        label: artifact.label,
        storageKey: artifact.storageKey,
        mimeType: artifact.mimeType,
        textContent: artifact.textContent,
      },
    });
  }
}

async function processTailoringDraftJob(workerJob: PrismaWorkerJob, runType: "generate" | "revision") {
  const payload = workerJob.payload as {
    applicationId: string;
    resumeFeedback?: string;
    coverLetterFeedback?: string;
  };
  const application = await prisma.application.findUnique({
    where: { id: payload.applicationId },
    include: { job: { include: { occurrences: { orderBy: [{ fetchedAt: "desc" }] } } } },
  });
  if (!application || !application.job) return;

  const user = await getDefaultUser();
  const resume = await resolveApplicationResume(application, user.id);
  if (!resume || resume.status !== ResumeStatus.READY || !resume.parsedJson) {
    await prisma.application.update({
      where: { id: application.id },
      data: { tailoringStatus: TailoringStatus.FAILED, resumeReady: false },
    });
    await upsertApplicationPackageRecord(application.id);
    await prisma.tailoringRun.create({
      data: {
        applicationId: application.id,
        runType,
        status: TailoringStatus.FAILED,
        errorText: "A parsed resume is required before tailoring can run.",
        resumeFeedback: payload.resumeFeedback,
        coverLetterFeedback: payload.coverLetterFeedback,
      },
    });
    return;
  }

  const packageRecord = await upsertApplicationPackageRecord(application.id);
  await prisma.application.update({
    where: { id: application.id },
    data: {
      resumeId: resume.id,
      tailoringStatus: runType === "revision" ? TailoringStatus.REVISION_REQUESTED : TailoringStatus.RUNNING,
      resumeReady: false,
    },
  });
  await prisma.applicationPackage.update({
    where: { applicationId: application.id },
    data: {
      status: runType === "revision" ? TailoringStatus.REVISION_REQUESTED : TailoringStatus.RUNNING,
      approvedAt: null,
    },
  });

  const tailoringRun = await prisma.tailoringRun.create({
    data: {
      applicationId: application.id,
      applicationPackageId: packageRecord.id,
      runType,
      status: TailoringStatus.RUNNING,
      resumeFeedback: payload.resumeFeedback,
      coverLetterFeedback: payload.coverLetterFeedback,
    },
  });

  try {
    const tailored = await generateTailoredPackage({
      parsedResume: resume.parsedJson as ParsedResume,
      job: toNormalizedJob(application.job),
      resumeFeedback: payload.resumeFeedback,
      coverLetterFeedback: payload.coverLetterFeedback,
    });
    await prisma.tailoringRun.update({
      where: { id: tailoringRun.id },
      data: {
        model: tailored.model,
        output: {
          resume: tailored.resume,
          coverLetter: tailored.coverLetter,
        } as unknown as Prisma.InputJsonValue,
      },
    });
    await createWorkerJob(WorkerJobType.PDF_RENDER, {
      applicationId: application.id,
      applicationPackageId: packageRecord.id,
      tailoringRunId: tailoringRun.id,
      resume: tailored.resume,
      coverLetter: tailored.coverLetter,
    } as unknown as Prisma.InputJsonValue);
  } catch (error) {
    const errorText = error instanceof Error ? error.message : String(error);
    await prisma.tailoringRun.update({
      where: { id: tailoringRun.id },
      data: { status: TailoringStatus.FAILED, errorText, finishedAt: new Date() },
    });
    await prisma.application.update({
      where: { id: application.id },
      data: { tailoringStatus: TailoringStatus.FAILED, resumeReady: false },
    });
    await prisma.applicationPackage.update({
      where: { applicationId: application.id },
      data: { status: TailoringStatus.FAILED },
    });
  }
}

async function processPdfRenderJob(workerJob: PrismaWorkerJob) {
  const payload = workerJob.payload as unknown as {
    applicationId: string;
    applicationPackageId: string;
    tailoringRunId: string;
    resume: TailoredResumeDraft;
    coverLetter: TailoredCoverLetterDraft;
  };
  const latestRun = await prisma.tailoringRun.findFirst({
    where: { applicationId: payload.applicationId },
    orderBy: [{ createdAt: "desc" }],
  });
  if (!latestRun || latestRun.id !== payload.tailoringRunId) {
    await prisma.tailoringRun.updateMany({
      where: { id: payload.tailoringRunId },
      data: {
        status: TailoringStatus.FAILED,
        errorText: "Superseded by a newer tailoring revision.",
        finishedAt: new Date(),
      },
    });
    return;
  }

  await replacePackageArtifacts({
    applicationId: payload.applicationId,
    packageId: payload.applicationPackageId,
    resume: payload.resume,
    coverLetter: payload.coverLetter,
  });

  await prisma.applicationPackage.update({
    where: { id: payload.applicationPackageId },
    data: {
      status: TailoringStatus.REVIEW_READY,
      resumeSource: payload.resume as unknown as Prisma.InputJsonValue,
      coverLetterSource: payload.coverLetter as unknown as Prisma.InputJsonValue,
      approvedAt: null,
    },
  });
  await prisma.tailoringRun.update({
    where: { id: payload.tailoringRunId },
    data: {
      status: TailoringStatus.REVIEW_READY,
      finishedAt: new Date(),
    },
  });
  const existingApplication = await prisma.application.findUnique({
    where: { id: payload.applicationId },
    select: { statusHistory: true },
  });
  await prisma.application.update({
    where: { id: payload.applicationId },
    data: {
      status: ApplicationStage.TAILORED,
      tailoringStatus: TailoringStatus.REVIEW_READY,
      resumeReady: true,
      statusHistory: [
        ...((existingApplication?.statusHistory as Application["statusHistory"] | null) ?? []),
        { status: "tailored", timestamp: new Date().toISOString() },
      ] as unknown as Prisma.InputJsonValue,
    },
  });
}

async function processWorkerJob(job: PrismaWorkerJob) {
  switch (job.type) {
    case WorkerJobType.RESUME_PARSE:
      await processResumeParseJob(job);
      return;
    case WorkerJobType.SEARCH_RUN:
      await processSearchRunJob(job);
      return;
    case WorkerJobType.AI_MATCH:
      await processAiMatchJob(job);
      return;
    case WorkerJobType.TAILORING_GENERATE:
      await processTailoringDraftJob(job, "generate");
      return;
    case WorkerJobType.TAILORING_REVISION:
      await processTailoringDraftJob(job, "revision");
      return;
    case WorkerJobType.PDF_RENDER:
      await processPdfRenderJob(job);
      return;
    default:
      return;
  }
}

export async function processDueWorkerJobs({ limit = 10 }: { limit?: number } = {}) {
  const jobs = await prisma.workerJob.findMany({
    where: {
      status: WorkerJobStatus.PENDING,
      availableAt: { lte: new Date() },
    },
    orderBy: [{ createdAt: "asc" }],
    take: limit,
  });

  let processed = 0;
  for (const job of jobs) {
    await prisma.workerJob.update({
      where: { id: job.id },
      data: {
        status: WorkerJobStatus.RUNNING,
        startedAt: new Date(),
        attempts: { increment: 1 },
      },
    });

    try {
      await processWorkerJob(job);
      await prisma.workerJob.update({
        where: { id: job.id },
        data: { status: WorkerJobStatus.SUCCEEDED, finishedAt: new Date(), errorText: null },
      });
    } catch (error) {
      await prisma.workerJob.update({
        where: { id: job.id },
        data: {
          status: WorkerJobStatus.FAILED,
          finishedAt: new Date(),
          errorText: error instanceof Error ? error.message : String(error),
        },
      });
      logger.error("Worker job failed", { id: job.id, type: job.type, error: String(error) });
    }
    processed += 1;
  }

  return processed;
}

export async function getDefaultUser() {
  const user = await prisma.user.findUnique({ where: { email: DEFAULT_USER_EMAIL } });
  if (user) return user;
  return prisma.user.create({ data: { email: DEFAULT_USER_EMAIL, name: "Local User" } });
}

export async function getCandidateProfileView(): Promise<UserPreferences> {
  const user = await getDefaultUser();
  return getOrCreateUserPreferences(user.id);
}

export async function upsertCandidateProfile(payload: CandidateProfilePayload): Promise<UserPreferences> {
  const user = await getDefaultUser();
  const profile = await prisma.candidateProfile.upsert({
    where: { userId: user.id },
    update: {
      targetTitles: payload.targetTitles,
      preferredLocations: payload.locations,
      workplaceTypes: payload.workplaceModels,
      salaryMin: payload.salaryRange?.min,
      salaryMax: payload.salaryRange?.max,
      visaRequired: payload.visaRequired,
      excludedCompanies: payload.excludedCompanies,
      industries: payload.industries,
    },
    create: {
      userId: user.id,
      targetTitles: payload.targetTitles,
      preferredLocations: payload.locations,
      workplaceTypes: payload.workplaceModels,
      salaryMin: payload.salaryRange?.min,
      salaryMax: payload.salaryRange?.max,
      visaRequired: payload.visaRequired,
      excludedCompanies: payload.excludedCompanies,
      industries: payload.industries,
    },
  });
  return toUserPreferences(profile);
}

export async function listResumes(): Promise<ResumeRecord[]> {
  const user = await getDefaultUser();
  const resumes = await prisma.resume.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });
  return resumes.map(toResumeView);
}

export async function uploadResume(input: { name: string; file: File }): Promise<ResumeRecord> {
  if (input.file.type !== "application/pdf") {
    throw new Error("Only PDF resumes are supported right now.");
  }
  if (input.file.size > MAX_RESUME_SIZE_BYTES) {
    throw new Error("Resume uploads are limited to 5 MB.");
  }

  const user = await getDefaultUser();
  const buffer = Buffer.from(await input.file.arrayBuffer());
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const resumeId = `resume-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storageKey = path.join(user.id, `${resumeId}.pdf`).replace(/\\/g, "/");

  await getStorageProvider().putObject(storageKey, buffer, input.file.type);

  const defaultResume = await prisma.resume.findFirst({ where: { userId: user.id, isDefault: true } });
  const resume = await prisma.resume.create({
    data: {
      userId: user.id,
      name: input.name.trim() || input.file.name.replace(/\.pdf$/i, ""),
      originalFilename: input.file.name,
      mimeType: input.file.type,
      sizeBytes: input.file.size,
      storageKey,
      sha256,
      isDefault: !defaultResume,
      status: ResumeStatus.QUEUED,
    },
  });

  await createWorkerJob(WorkerJobType.RESUME_PARSE, { resumeId: resume.id });
  return toResumeView(resume);
}

export async function setDefaultResume(resumeId: string): Promise<ResumeRecord> {
  const user = await getDefaultUser();
  await prisma.resume.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
  const updated = await prisma.resume.update({ where: { id: resumeId }, data: { isDefault: true } });
  return toResumeView(updated);
}

export async function deleteResume(resumeId: string) {
  const resume = await prisma.resume.findUnique({ where: { id: resumeId } });
  if (!resume) return;
  await getStorageProvider().deleteObject(resume.storageKey).catch(() => undefined);
  await prisma.resume.delete({ where: { id: resumeId } });
}

export async function listSavedSearches(): Promise<SavedSearch[]> {
  const user = await getDefaultUser();
  const savedSearches = await prisma.savedSearch.findMany({
    where: { userId: user.id },
    include: { resume: true },
    orderBy: [{ createdAt: "desc" }],
  });

  const relatedCounts = await prisma.alertJob.groupBy({
    by: ["savedSearchId"],
    where: { userId: user.id, dismissedAt: null },
    _count: { _all: true },
  });
  const rankedCounts = await prisma.jobMatch.groupBy({
    by: ["savedSearchId"],
    where: { userId: user.id, matchStatus: MatchStatus.READY },
    _count: { _all: true },
    _avg: { aiMatchScore: true },
  });
  const recommendedCounts = await prisma.jobMatch.groupBy({
    by: ["savedSearchId"],
    where: { userId: user.id, recommended: true, matchStatus: MatchStatus.READY },
    _count: { _all: true },
  });

  const relatedMap = new Map(relatedCounts.map((entry) => [entry.savedSearchId, entry._count._all]));
  const rankedMap = new Map(rankedCounts.map((entry) => [entry.savedSearchId, entry]));
  const recommendedMap = new Map(recommendedCounts.map((entry) => [entry.savedSearchId, entry._count._all]));

  return savedSearches.map((savedSearch) => {
    const filters = coerceSearchFilters(savedSearch.filters);
    const ranked = rankedMap.get(savedSearch.id);
    return {
      id: savedSearch.id,
      title: savedSearch.title,
      filters,
      tags: filtersToTags(filters),
      enabled: savedSearch.enabled,
      lastRun: savedSearch.lastRunAt?.toISOString() ?? null,
      nextRun: savedSearch.nextRunAt?.toISOString() ?? null,
      syncFrequency: `Every ${savedSearch.scheduleHours} hours`,
      scheduleHours: savedSearch.scheduleHours,
      relatedJobsCount: relatedMap.get(savedSearch.id) ?? 0,
      rankedJobsCount: ranked?._count._all ?? 0,
      recommendedJobsCount: recommendedMap.get(savedSearch.id) ?? 0,
      newMatchesCount: savedSearch.newMatchesCount,
      relevanceScore: Math.round(ranked?._avg.aiMatchScore ?? 0),
      status: toSavedSearchStatus(savedSearch),
      sources: ["jsearch", "adzuna"] as SavedSearch["sources"],
      latestRunStatus: toRunStatus(savedSearch.latestRunStatus) ?? null,
      latestRunId: savedSearch.latestRunId ?? null,
      resumeId: savedSearch.resumeId ?? null,
      resumeName: savedSearch.resume?.name ?? null,
      resumeStatus: toResumeStatus(savedSearch.resume?.status) ?? null,
    } satisfies SavedSearch;
  });
}

export async function createSavedSearch(payload: SavedSearchFormData): Promise<SavedSearch> {
  const user = await getDefaultUser();
  const filters: SearchFilters = {
    keywords: payload.keywords,
    locations: payload.locations,
    workplaceTypes: payload.workplaceTypes,
    salaryRange: payload.salaryRange,
    industries: payload.industries,
    excludedCompanies: payload.excludedCompanies,
  };

  const created = await prisma.savedSearch.create({
    data: {
      userId: user.id,
      title: payload.title,
      enabled: payload.enabled,
      scheduleHours: 8,
      sources: ["jsearch", "adzuna"] as unknown as Prisma.InputJsonValue,
      filters: filters as unknown as Prisma.InputJsonValue,
      resumeId: payload.resumeId ?? null,
      nextRunAt: new Date(),
      latestRunStatus: RunStatus.PENDING,
    },
  });

  return (await listSavedSearches()).find((item) => item.id === created.id)!;
}

export async function updateSavedSearch(id: string, updates: { enabled?: boolean }): Promise<SavedSearch | null> {
  const savedSearch = await prisma.savedSearch.update({
    where: { id },
    data: {
      ...(typeof updates.enabled === "boolean" ? { enabled: updates.enabled } : {}),
    },
  });
  return (await listSavedSearches()).find((item) => item.id === savedSearch.id) ?? null;
}

export async function deleteSavedSearch(id: string) {
  await prisma.savedSearch.delete({ where: { id } });
}

export async function enqueueSavedSearchRun(id: string, triggerType: SearchRun["triggerType"] = "manual"): Promise<SearchRun> {
  const savedSearch = await prisma.savedSearch.findUnique({ where: { id } });
  if (!savedSearch) throw new Error("Saved search not found");

  const run = await prisma.searchRun.create({
    data: {
      savedSearchId: savedSearch.id,
      triggerType: triggerType.toUpperCase() as RunTriggerType,
      status: RunStatus.PENDING,
    },
  });

  await prisma.savedSearch.update({
    where: { id: savedSearch.id },
    data: { latestRunStatus: RunStatus.PENDING, latestRunId: run.id },
  });

  await createWorkerJob(WorkerJobType.SEARCH_RUN, { searchRunId: run.id });
  return toSearchRunView(run);
}

export async function runDueSavedSearches(): Promise<SearchRun[]> {
  const dueSearches = await prisma.savedSearch.findMany({
    where: { enabled: true, OR: [{ nextRunAt: null }, { nextRunAt: { lte: new Date() } }] },
    orderBy: [{ nextRunAt: "asc" }],
  });

  const runs: SearchRun[] = [];
  for (const savedSearch of dueSearches) {
    runs.push(await enqueueSavedSearchRun(savedSearch.id, "scheduled"));
  }
  return runs;
}

export async function listSearchRuns(savedSearchId: string): Promise<SearchRun[]> {
  const runs = await prisma.searchRun.findMany({ where: { savedSearchId }, orderBy: [{ startedAt: "desc" }], take: 10 });
  return runs.map(toSearchRunView);
}

export async function listJobs(filters: {
  alertId?: string;
  saved?: boolean;
  dismissed?: boolean;
  sortBy?: JobListSort;
} = {}): Promise<Job[]> {
  const user = await getDefaultUser();
  const alertJobs = await prisma.alertJob.findMany({
    where: {
      userId: user.id,
      ...(filters.alertId ? { savedSearchId: filters.alertId } : {}),
      ...(filters.saved === true ? { savedAt: { not: null } } : {}),
      ...(filters.saved === false ? { savedAt: null } : {}),
      ...(filters.dismissed === true ? { dismissedAt: { not: null } } : {}),
      ...(filters.dismissed === false ? { dismissedAt: null } : {}),
    },
    include: {
      job: {
        include: {
          occurrences: { orderBy: [{ fetchedAt: "desc" }] },
          applications: {
            where: { userId: user.id },
            orderBy: [{ updatedAt: "desc" }],
            take: 1,
            include: {
              resume: true,
              currentPackage: { include: { artifacts: true } },
            },
          },
        },
      },
      savedSearch: { include: { resume: true } },
      jobMatch: true,
    },
  });

  const jobs = (alertJobs as AlertJobRecord[])
    .filter((record) => record.job.status === "active")
    .map(toJobView);

  if (filters.alertId) {
    return jobs.sort((left, right) => {
      if ((filters.sortBy ?? "ai_match") === "recent") {
        return new Date(right.postedDate ?? 0).getTime() - new Date(left.postedDate ?? 0).getTime();
      }
      return (right.aiMatchScore ?? -1) - (left.aiMatchScore ?? -1) || new Date(right.postedDate ?? 0).getTime() - new Date(left.postedDate ?? 0).getTime();
    });
  }

  const deduped = new Map<string, Job>();
  for (const job of jobs) {
    const existing = deduped.get(job.id);
    if (!existing || (job.aiMatchScore ?? -1) > (existing.aiMatchScore ?? -1)) {
      deduped.set(job.id, job);
    }
  }

  return [...deduped.values()].sort((left, right) => {
    if ((filters.sortBy ?? "ai_match") === "recent") {
      return new Date(right.postedDate ?? 0).getTime() - new Date(left.postedDate ?? 0).getTime();
    }
    return (right.aiMatchScore ?? -1) - (left.aiMatchScore ?? -1) || new Date(right.postedDate ?? 0).getTime() - new Date(left.postedDate ?? 0).getTime();
  });
}

export async function getJobDetail(jobId: string): Promise<JobDetail | null> {
  const user = await getDefaultUser();
  const alertJob = await prisma.alertJob.findFirst({
    where: { userId: user.id, jobId },
    include: {
      job: {
        include: {
          occurrences: { orderBy: [{ fetchedAt: "desc" }] },
          applications: {
            where: { userId: user.id },
            orderBy: [{ updatedAt: "desc" }],
            take: 1,
            include: {
              resume: true,
              currentPackage: { include: { artifacts: true } },
            },
          },
        },
      },
      savedSearch: { include: { resume: true } },
      jobMatch: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });
  if (!alertJob) return null;

  const job = toJobView(alertJob as AlertJobRecord);
  return {
    ...job,
    description: alertJob.job.descriptionRaw,
    responsibilities: buildStringArray(alertJob.job.responsibilities),
    requirements: buildStringArray(alertJob.job.requirements),
    preferredQualifications: buildStringArray(alertJob.job.preferredQualifications),
    benefits: buildStringArray(alertJob.job.benefits),
    techStack: buildStringArray(alertJob.job.techStack),
    salaryRange:
      alertJob.job.compensationMin && alertJob.job.compensationMax
        ? { min: alertJob.job.compensationMin, max: alertJob.job.compensationMax }
        : null,
    rationale: buildStringArray(alertJob.jobMatch?.rationale),
    sourceType: fromSourceEnum(alertJob.job.occurrences[0]?.sourceType),
    occurrences: alertJob.job.occurrences.map((occurrence) => ({
      id: occurrence.id,
      source: fromSourceEnum(occurrence.sourceType),
      externalJobId: occurrence.externalJobId,
      applyUrl: occurrence.applyUrl,
      fetchedAt: occurrence.fetchedAt.toISOString(),
    })),
    strengths: buildStringArray(alertJob.jobMatch?.strengths),
    gaps: buildStringArray(alertJob.jobMatch?.gaps),
    summary: alertJob.jobMatch?.summary ?? null,
    confidence: alertJob.jobMatch?.confidence ?? null,
    lastRankedAt: alertJob.jobMatch?.lastRankedAt?.toISOString() ?? null,
    department: alertJob.job.department ?? null,
    team: alertJob.job.team ?? null,
  };
}

export async function setJobSaved(jobId: string) {
  const user = await getDefaultUser();
  const alertJob = await prisma.alertJob.findFirst({ where: { userId: user.id, jobId }, orderBy: [{ updatedAt: "desc" }] });
  const nextSavedAt = alertJob?.savedAt ? null : new Date();
  await prisma.alertJob.updateMany({ where: { userId: user.id, jobId }, data: { savedAt: nextSavedAt } });
  return { id: jobId, saved: Boolean(nextSavedAt) };
}

export async function setJobDismissed(jobId: string) {
  const user = await getDefaultUser();
  await prisma.alertJob.updateMany({ where: { userId: user.id, jobId }, data: { dismissedAt: new Date() } });
  return { id: jobId, dismissed: true };
}

function fromApplicationStage(stage: ApplicationStage): Application["status"] {
  switch (stage) {
    case ApplicationStage.TAILORED:
      return "tailored";
    case ApplicationStage.READY:
    case ApplicationStage.READY_TO_APPLY:
      return "ready_to_apply";
    case ApplicationStage.APPLIED:
      return "applied";
    case ApplicationStage.SHORTLISTED:
    case ApplicationStage.DISCOVERED:
    case ApplicationStage.INTERVIEW:
    case ApplicationStage.REJECTED:
    case ApplicationStage.ARCHIVED:
    default:
      return "shortlisted";
  }
}

function toApplicationStage(stage: Application["status"]): ApplicationStage {
  switch (stage) {
    case "tailored":
      return ApplicationStage.TAILORED;
    case "ready_to_apply":
      return ApplicationStage.READY_TO_APPLY;
    case "applied":
      return ApplicationStage.APPLIED;
    case "shortlisted":
    default:
      return ApplicationStage.SHORTLISTED;
  }
}

function toApplicationView(application: ApplicationRecord): Application {
  const feedback = application.feedback[0] ?? null;
  return {
    id: application.id,
    jobId: application.jobId,
    resumeId: application.resumeId ?? null,
    resumeName: application.resume?.name ?? null,
    title: application.title,
    company: application.company,
    location: application.location,
    companyTag: application.companyTag ?? "General",
    status: fromApplicationStage(application.status),
    tailoringStatus: toTailoringStatus(application.tailoringStatus),
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
    appliedAt: application.appliedAt?.toISOString() ?? null,
    statusHistory: (application.statusHistory as unknown as Application["statusHistory"]) ?? [],
    resumeReady: application.resumeReady,
    package: toApplicationPackageView(application.currentPackage),
    latestFeedback: feedback
      ? {
          id: feedback.id,
          resumeFeedback: feedback.resumeFeedback ?? null,
          coverLetterFeedback: feedback.coverLetterFeedback ?? null,
          createdAt: feedback.createdAt.toISOString(),
        }
      : null,
    applyExecutionStatus: application.applyExecutionStatus ?? null,
  };
}

export async function listApplications(): Promise<Application[]> {
  const user = await getDefaultUser();
  const applications = await prisma.application.findMany({
    where: {
      userId: user.id,
      status: { in: [ApplicationStage.SHORTLISTED, ApplicationStage.TAILORED, ApplicationStage.READY_TO_APPLY, ApplicationStage.APPLIED] },
    },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
    orderBy: [{ createdAt: "desc" }],
  });
  return (applications as ApplicationRecord[]).map(toApplicationView);
}

export async function shortlistJob(jobId: string): Promise<Application> {
  const user = await getDefaultUser();
  const existing = await prisma.application.findFirst({
    where: { userId: user.id, jobId },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  if (existing) return toApplicationView(existing as ApplicationRecord);

  const job = await prisma.job.findUnique({
    where: { id: jobId },
  });
  if (!job) throw new Error("Job not found");

  const resume = await resolveApplicationResume({
    id: "",
    userId: user.id,
    jobId,
    resumeId: null,
    title: job.title,
    company: job.company,
    location: job.location,
    companyTag: null,
    status: ApplicationStage.SHORTLISTED,
    tailoringStatus: TailoringStatus.QUEUED,
    createdAt: new Date(),
    updatedAt: new Date(),
    appliedAt: null,
    interviewDate: null,
    interviewTime: null,
    interviewType: null,
    statusHistory: [],
    resumeReady: false,
    applyExecutionStatus: null,
    applyExecutionRequestedAt: null,
  } as PrismaApplication, user.id);

  const now = new Date();
  const statusHistory = [{ status: "shortlisted", timestamp: now.toISOString() }];

  const application = await prisma.application.create({
    data: {
      userId: user.id,
      jobId,
      resumeId: resume?.id ?? null,
      title: job.title,
      company: job.company,
      location: job.location,
      companyTag: buildStringArray(job.tags)[0] ?? "General",
      status: ApplicationStage.SHORTLISTED,
      tailoringStatus: TailoringStatus.QUEUED,
      statusHistory: statusHistory as unknown as Prisma.InputJsonValue,
      resumeReady: false,
      applyExecutionStatus: null,
    },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  await upsertApplicationPackageRecord(application.id);
  await createWorkerJob(WorkerJobType.TAILORING_GENERATE, { applicationId: application.id });
  return toApplicationView(application as ApplicationRecord);
}

export async function updateApplicationStage(id: string, stage: Application["status"]): Promise<Application> {
  const existing = await prisma.application.findUnique({
    where: { id },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  if (!existing) throw new Error("Application not found");

  const now = new Date();
  const statusHistory = [
    ...((existing.statusHistory as unknown as Application["statusHistory"]) ?? []),
    { status: stage, timestamp: now.toISOString() },
  ];

  const updated = await prisma.application.update({
    where: { id },
    data: {
      status: toApplicationStage(stage),
      tailoringStatus:
        stage === "ready_to_apply"
          ? TailoringStatus.APPROVED
          : stage === "tailored"
            ? TailoringStatus.REVIEW_READY
            : existing.tailoringStatus,
      appliedAt: stage === "applied" ? now : existing.appliedAt,
      statusHistory: statusHistory as unknown as Prisma.InputJsonValue,
    },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  return toApplicationView(updated as ApplicationRecord);
}

export async function getApplicationDetail(id: string): Promise<ApplicationDetail | null> {
  const user = await getDefaultUser();
  const application = await prisma.application.findFirst({
    where: { id, userId: user.id },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }] },
      job: { include: { occurrences: { orderBy: [{ fetchedAt: "desc" }] } } },
    },
  });
  if (!application) return null;

  const job = application.job ? await getJobDetail(application.job.id) : null;
  const record = application as ApplicationRecord;
  const detail: ApplicationDetail = {
    ...toApplicationView(record),
    job,
    feedbackHistory: application.feedback.map((feedback) => ({
      id: feedback.id,
      resumeFeedback: feedback.resumeFeedback ?? null,
      coverLetterFeedback: feedback.coverLetterFeedback ?? null,
      createdAt: feedback.createdAt.toISOString(),
    })),
  };
  return detail;
}

export async function approveApplicationPackage(id: string): Promise<Application> {
  const existing = await prisma.application.findUnique({
    where: { id },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  if (!existing) throw new Error("Application not found");

  const now = new Date();
  if (existing.currentPackage) {
    await prisma.applicationPackage.update({
      where: { id: existing.currentPackage.id },
      data: {
        status: TailoringStatus.APPROVED,
        approvedAt: now,
      },
    });
  }

  const updated = await prisma.application.update({
    where: { id },
    data: {
      status: ApplicationStage.READY_TO_APPLY,
      tailoringStatus: TailoringStatus.APPROVED,
      statusHistory: [
        ...((existing.statusHistory as unknown as Application["statusHistory"]) ?? []),
        { status: "ready_to_apply", timestamp: now.toISOString() },
      ] as unknown as Prisma.InputJsonValue,
    },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  return toApplicationView(updated as ApplicationRecord);
}

export async function requestApplicationRevision(id: string, payload: PackageRevisionPayload): Promise<Application> {
  const existing = await prisma.application.findUnique({
    where: { id },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  if (!existing) throw new Error("Application not found");

  const pkg = await upsertApplicationPackageRecord(id);
  const feedback = await prisma.packageFeedback.create({
    data: {
      applicationId: id,
      applicationPackageId: pkg.id,
      resumeFeedback: payload.resumeFeedback?.trim() || null,
      coverLetterFeedback: payload.coverLetterFeedback?.trim() || null,
    },
  });
  const now = new Date();
  const updated = await prisma.application.update({
    where: { id },
    data: {
      tailoringStatus: TailoringStatus.REVISION_REQUESTED,
      statusHistory: [
        ...((existing.statusHistory as unknown as Application["statusHistory"]) ?? []),
        { status: "tailored", timestamp: now.toISOString() },
      ] as unknown as Prisma.InputJsonValue,
    },
    include: {
      resume: true,
      currentPackage: { include: { artifacts: true } },
      feedback: { orderBy: [{ createdAt: "desc" }], take: 1 },
    },
  });
  await createWorkerJob(WorkerJobType.TAILORING_REVISION, {
    applicationId: id,
    resumeFeedback: feedback.resumeFeedback ?? undefined,
    coverLetterFeedback: feedback.coverLetterFeedback ?? undefined,
  });
  return toApplicationView(updated as ApplicationRecord);
}

export async function getArtifactDownload(id: string, artifactId: string) {
  const user = await getDefaultUser();
  const application = await prisma.application.findFirst({
    where: { id, userId: user.id },
    include: { currentPackage: { include: { artifacts: true } } },
  });
  const artifact = application?.currentPackage?.artifacts.find((item) => item.id === artifactId);
  if (!artifact) return null;
  const body = await getStorageProvider().getObject(artifact.storageKey);
  return {
    filename: path.basename(artifact.storageKey),
    mimeType: artifact.mimeType,
    body,
  };
}

export async function getTrackerMetrics(): Promise<TrackerMetrics> {
  const applications = await listApplications();
  const byStatus: TrackerMetrics["byStatus"] = {
    shortlisted: 0,
    tailored: 0,
    ready_to_apply: 0,
    applied: 0,
  };
  for (const application of applications) byStatus[application.status] += 1;

  return {
    responseRate: 0,
    averageTimeToInterview: 0,
    activeOffers: 0,
    byStatus,
  };
}

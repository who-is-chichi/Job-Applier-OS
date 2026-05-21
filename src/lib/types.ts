export type ApplicationStage =
  | "shortlisted"
  | "tailored"
  | "ready_to_apply"
  | "applied";

export type TailoringStatus =
  | "queued"
  | "running"
  | "review_ready"
  | "revision_requested"
  | "failed"
  | "approved";

export type ArtifactType =
  | "resume_source"
  | "cover_letter_source"
  | "resume_pdf"
  | "cover_letter_pdf";

export type WorkplaceModel = "remote" | "hybrid" | "onsite";
export type JobComplexity = "low" | "medium" | "high";
export type SearchStatus = "stable" | "learning" | "paused" | "running" | "failed";
export type AlertRunStatus = "pending" | "running" | "succeeded" | "failed";
export type RunTriggerType = "manual_create" | "manual" | "scheduled";
export type MatchGrade = "A" | "B" | "C";
export type SourceType = "greenhouse" | "ashby" | "smartrecruiters" | "workable" | "jsearch" | "adzuna";
export type ResumeStatus = "queued" | "parsing" | "ready" | "parse_failed";
export type JobMatchStatus = "pending" | "ready" | "skipped" | "failed" | "resume_needed" | "parse_failed";
export type JobListSort = "ai_match" | "recent";

export interface SalaryRange {
  min: number;
  max: number;
}

export interface SearchFilters {
  keywords: string[];
  locations: string[];
  workplaceTypes: WorkplaceModel[];
  salaryRange?: SalaryRange;
  industries?: string[];
  excludedCompanies?: string[];
  visaRequired?: boolean;
}

export interface ResumeParsedData {
  candidateSummary: string;
  skills: string[];
  experiences: string[];
  education: string[];
  keywords: string[];
}

export interface ResumeRecord {
  id: string;
  name: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  isDefault: boolean;
  status: ResumeStatus;
  parsedAt?: string | null;
  errorText?: string | null;
  createdAt: string;
  updatedAt: string;
  parsedJson?: ResumeParsedData | null;
}

export interface SavedSearch {
  id: string;
  title: string;
  filters: SearchFilters;
  tags: string[];
  enabled: boolean;
  lastRun?: string | null;
  nextRun?: string | null;
  syncFrequency: string;
  scheduleHours: number;
  relatedJobsCount: number;
  rankedJobsCount: number;
  recommendedJobsCount: number;
  newMatchesCount: number;
  relevanceScore: number;
  status: SearchStatus;
  sources: SourceType[];
  latestRunStatus?: AlertRunStatus | null;
  latestRunId?: string | null;
  resumeId?: string | null;
  resumeName?: string | null;
  resumeStatus?: ResumeStatus | null;
}

export interface SearchRunStats {
  processedSources: number;
  processedJobs: number;
  relatedJobs: number;
  rankedJobs: number;
  recommendedJobs: number;
  newMatches: number;
  dedupedJobs: number;
  failedSources: number;
  failedRanks: number;
}

export interface SearchRun {
  id: string;
  savedSearchId: string;
  triggerType: RunTriggerType;
  status: AlertRunStatus;
  startedAt: string;
  finishedAt?: string | null;
  stats?: SearchRunStats | null;
  errorText?: string | null;
}

export interface JobScoreBreakdown {
  eligibilityScore: number;
  fitScore: number;
  opportunityScore: number;
  finalScore: number;
  grade: MatchGrade;
}

export interface JobOccurrenceSummary {
  id: string;
  source: SourceType;
  externalJobId: string;
  applyUrl: string;
  fetchedAt: string;
}

export interface ReferralConnection {
  id: string;
  name: string;
  title: string;
  avatar: string;
  connectionType: "direct" | "second-degree";
}

export interface GeneratedArtifactSummary {
  id: string;
  type: ArtifactType;
  label: string;
  mimeType: string;
  textContent?: string | null;
  createdAt: string;
}

export interface ApplicationPackageSummary {
  id: string;
  status: TailoringStatus;
  approvedAt?: string | null;
  updatedAt: string;
  resumeSource?: TailoredResumeDraft | null;
  coverLetterSource?: TailoredCoverLetterDraft | null;
  artifacts: GeneratedArtifactSummary[];
}

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  workplaceType: WorkplaceModel;
  fitScore: number;
  aiMatchScore: number | null;
  matchStatus: JobMatchStatus;
  recommended: boolean;
  complexity: JobComplexity;
  matchReason: string;
  retrievalReason: string;
  keywordHits: string[];
  companyLogo: string;
  saved: boolean;
  dismissed: boolean;
  source: SourceType;
  tags: string[];
  postedDate: string | null;
  grade: MatchGrade | null;
  scoreBreakdown: JobScoreBreakdown | null;
  applyUrl: string;
  alertId: string;
  alertTitle: string;
  alertResumeName?: string | null;
  applicationId?: string | null;
  applicationStage?: ApplicationStage | null;
  tailoringStatus?: TailoringStatus | null;
}

export interface JobDetail extends Job {
  description: string;
  responsibilities: string[];
  requirements: string[];
  preferredQualifications: string[];
  benefits: string[];
  techStack: string[];
  salaryRange?: SalaryRange | null;
  rationale: string[];
  sourceType: SourceType;
  occurrences: JobOccurrenceSummary[];
  strengths: string[];
  gaps: string[];
  summary?: string | null;
  confidence?: number | null;
  lastRankedAt?: string | null;
  department?: string | null;
  team?: string | null;
}

export interface StatusHistoryEntry {
  status: ApplicationStage;
  timestamp: string;
}

export interface TailoredResumeBullet {
  source: string;
  rewrite: string;
}

export interface TailoredResumeDraft {
  headline: string;
  summary: string;
  bullets: TailoredResumeBullet[];
  skills: string[];
}

export interface TailoredCoverLetterDraft {
  greeting: string;
  opening: string;
  body: string[];
  closing: string;
}

export interface PackageFeedbackRecord {
  id: string;
  resumeFeedback?: string | null;
  coverLetterFeedback?: string | null;
  createdAt: string;
}

export interface Application {
  id: string;
  jobId?: string | null;
  resumeId?: string | null;
  resumeName?: string | null;
  title: string;
  company: string;
  location: string;
  companyTag: string;
  status: ApplicationStage;
  tailoringStatus: TailoringStatus;
  createdAt: string;
  updatedAt: string;
  appliedAt?: string | null;
  statusHistory: StatusHistoryEntry[];
  resumeReady: boolean;
  package?: ApplicationPackageSummary | null;
  latestFeedback?: PackageFeedbackRecord | null;
  applyExecutionStatus?: string | null;
}

export interface ApplicationDetail extends Application {
  job?: JobDetail | null;
  feedbackHistory: PackageFeedbackRecord[];
}

export interface TrackerMetrics {
  responseRate: number;
  averageTimeToInterview: number;
  activeOffers: number;
  byStatus: Record<ApplicationStage, number>;
}

export interface UserPreferences {
  targetTitles: string[];
  locations: string[];
  workplaceModels: WorkplaceModel[];
  salaryRange?: SalaryRange;
  visaRequired: boolean;
  excludedCompanies: string[];
  industries: string[];
}

export interface OnboardingFormData {
  targetTitles: string[];
  preferredLocations: string[];
  workplaceModels: WorkplaceModel[];
  salaryRange: SalaryRange;
  visaRequired: boolean;
  excludedCompanies: string[];
  targetIndustries: string[];
}

export interface SavedSearchFormData {
  title: string;
  keywords: string[];
  locations: string[];
  workplaceTypes: WorkplaceModel[];
  salaryRange?: SalaryRange;
  industries: string[];
  excludedCompanies: string[];
  enabled: boolean;
  resumeId?: string | null;
}

export interface PackageRevisionPayload {
  resumeFeedback?: string;
  coverLetterFeedback?: string;
}

export type CandidateProfilePayload = UserPreferences;

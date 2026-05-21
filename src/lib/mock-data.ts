import type {
  Application,
  Job,
  JobDetail,
  SavedSearch,
  TrackerMetrics,
  UserPreferences,
} from "./types";

export const mockJobs: Job[] = [];

export const mockJobDetails: Record<string, JobDetail> = {};

export const mockSavedSearches: SavedSearch[] = [];

export const mockApplications: Application[] = [];

export const mockTrackerMetrics: TrackerMetrics = {
  responseRate: 0,
  averageTimeToInterview: 0,
  activeOffers: 0,
  byStatus: {
    shortlisted: 0,
    tailored: 0,
    ready_to_apply: 0,
    applied: 0,
  },
};

export const mockUserPreferences: UserPreferences = {
  targetTitles: [],
  locations: [],
  workplaceModels: ["remote"],
  salaryRange: undefined,
  visaRequired: false,
  excludedCompanies: [],
  industries: [],
};

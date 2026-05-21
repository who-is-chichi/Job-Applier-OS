import type { NormalizedJobRecord } from "./connectors";
import type { SearchFilters, WorkplaceModel } from "@/lib/types";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// JSearch (RapidAPI) — searches Indeed, LinkedIn, Glassdoor
// ---------------------------------------------------------------------------

interface JSearchJob {
  job_id: string;
  employer_name: string;
  employer_logo?: string | null;
  job_title: string;
  job_description: string;
  job_is_remote: boolean;
  job_employment_type?: string | null;
  job_city?: string | null;
  job_state?: string | null;
  job_country?: string | null;
  job_apply_link: string;
  job_posted_at_datetime_utc?: string | null;
  job_min_salary?: number | null;
  job_max_salary?: number | null;
  job_required_skills?: string[] | null;
  job_highlights?: {
    Qualifications?: string[];
    Responsibilities?: string[];
    Benefits?: string[];
  } | null;
}

interface JSearchResponse {
  data?: JSearchJob[];
  status?: string;
}

async function fetchJSearchJobs(filters: SearchFilters): Promise<NormalizedJobRecord[]> {
  const apiKey = process.env.JSEARCH_API_KEY;
  if (!apiKey) {
    logger.warn("[aggregator] JSEARCH_API_KEY not set — skipping JSearch");
    return [];
  }

  const keywords = filters.keywords.join(" ");
  const location = filters.locations[0];
  const query = location ? `${keywords} in ${location}` : keywords;

  const params = new URLSearchParams({
    query,
    num_pages: "3",
    date_posted: "month",
  });

  const onlyRemote = filters.workplaceTypes.length > 0 && filters.workplaceTypes.every((t) => t === "remote");
  if (onlyRemote) params.set("remote_jobs_only", "true");

  const url = `https://jsearch.p.rapidapi.com/search?${params.toString()}`;

  try {
    const response = await fetch(url, {
      headers: {
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
      },
      next: { revalidate: 0 },
    });

    if (!response.ok) {
      logger.error("[aggregator] JSearch request failed", { status: response.status });
      return [];
    }

    const body = (await response.json()) as JSearchResponse;
    const jobs = body.data ?? [];
    logger.info(`[aggregator] JSearch returned ${jobs.length} jobs`);

    return jobs.map((job): NormalizedJobRecord => ({
      externalJobId: job.job_id,
      sourceType: "jsearch",
      sourceCatalogId: "jsearch",
      company: job.employer_name,
      title: job.job_title,
      location: [job.job_city, job.job_state, job.job_country].filter(Boolean).join(", ") || "Remote",
      workplaceType: job.job_is_remote ? "remote" : "onsite",
      employmentType: job.job_employment_type?.toLowerCase() ?? "full-time",
      descriptionRaw: job.job_description ?? "",
      responsibilities: job.job_highlights?.Responsibilities ?? [],
      requirements: job.job_highlights?.Qualifications ?? [],
      preferredQualifications: [],
      benefits: job.job_highlights?.Benefits ?? [],
      techStack: job.job_required_skills ?? [],
      tags: [],
      compensationMin: job.job_min_salary ?? undefined,
      compensationMax: job.job_max_salary ?? undefined,
      applyUrl: job.job_apply_link,
      postedAt: job.job_posted_at_datetime_utc ?? undefined,
      payload: job,
    }));
  } catch (error) {
    logger.error("[aggregator] JSearch fetch error", { error: String(error) });
    return [];
  }
}

// ---------------------------------------------------------------------------
// Adzuna — free tier, 10M+ listings
// ---------------------------------------------------------------------------

interface AdzunaJob {
  id: string;
  title: string;
  description: string;
  created: string;
  redirect_url: string;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_is_predicted?: string | null;
  contract_time?: string | null;
  location: { display_name: string; area?: string[] };
  company: { display_name: string };
  category: { label: string; tag: string };
}

interface AdzunaResponse {
  results?: AdzunaJob[];
  count?: number;
}

function detectWorkplaceType(title: string, description: string): WorkplaceModel {
  const text = `${title} ${description}`.toLowerCase();
  if (text.includes("hybrid")) return "hybrid";
  if (text.includes("remote") || text.includes("work from home") || text.includes("wfh")) return "remote";
  return "onsite";
}

async function fetchAdzunaJobs(filters: SearchFilters): Promise<NormalizedJobRecord[]> {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) {
    logger.warn("[aggregator] ADZUNA_APP_ID/ADZUNA_APP_KEY not set — skipping Adzuna");
    return [];
  }

  const params = new URLSearchParams({
    app_id: appId,
    app_key: appKey,
    results_per_page: "50",
    max_days_old: "30",
    what: filters.keywords.join(" "),
    "content-type": "application/json",
  });

  if (filters.locations[0]) params.set("where", filters.locations[0]);
  if (filters.salaryRange?.min) params.set("salary_min", String(filters.salaryRange.min));

  const url = `https://api.adzuna.com/v1/api/jobs/us/search/1?${params.toString()}`;

  try {
    const response = await fetch(url, { next: { revalidate: 0 } });

    if (!response.ok) {
      logger.error("[aggregator] Adzuna request failed", { status: response.status });
      return [];
    }

    const body = (await response.json()) as AdzunaResponse;
    const jobs = body.results ?? [];
    logger.info(`[aggregator] Adzuna returned ${jobs.length} jobs`);

    return jobs.map((job): NormalizedJobRecord => ({
      externalJobId: job.id,
      sourceType: "adzuna",
      sourceCatalogId: "adzuna",
      company: job.company.display_name,
      title: job.title,
      location: job.location.display_name,
      workplaceType: detectWorkplaceType(job.title, job.description),
      employmentType: job.contract_time ?? "full-time",
      descriptionRaw: job.description,
      responsibilities: [],
      requirements: [],
      preferredQualifications: [],
      benefits: [],
      techStack: [],
      tags: [job.category.label],
      compensationMin: job.salary_min ?? undefined,
      compensationMax: job.salary_max ?? undefined,
      applyUrl: job.redirect_url,
      postedAt: job.created,
      payload: job,
    }));
  } catch (error) {
    logger.error("[aggregator] Adzuna fetch error", { error: String(error) });
    return [];
  }
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export async function fetchAggregatorJobs(filters: SearchFilters): Promise<NormalizedJobRecord[]> {
  const [jsearchResult, adzunaResult] = await Promise.allSettled([
    fetchJSearchJobs(filters),
    fetchAdzunaJobs(filters),
  ]);

  const jsearchJobs = jsearchResult.status === "fulfilled" ? jsearchResult.value : [];
  const adzunaJobs = adzunaResult.status === "fulfilled" ? adzunaResult.value : [];

  if (jsearchResult.status === "rejected") {
    logger.error("[aggregator] JSearch settled rejected", { reason: String(jsearchResult.reason) });
  }
  if (adzunaResult.status === "rejected") {
    logger.error("[aggregator] Adzuna settled rejected", { reason: String(adzunaResult.reason) });
  }

  logger.info(`[aggregator] Total jobs fetched: ${jsearchJobs.length} jsearch + ${adzunaJobs.length} adzuna`);
  return [...jsearchJobs, ...adzunaJobs];
}

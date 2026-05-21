import type { SourceCatalog, SourceType as PrismaSourceType } from "@prisma/client";
import { connectorFixtures } from "./fixtures";
import type { SourceType, WorkplaceModel } from "@/lib/types";

type GreenhousePayload = (typeof connectorFixtures)["greenhouse-brightpath"];
type GreenhouseJobPayload = GreenhousePayload["jobs"][number];
type AshbyPayload = (typeof connectorFixtures)["ashby-northstar"];
type AshbyJobPayload = AshbyPayload["jobs"][number];
type SmartRecruitersPayload = (typeof connectorFixtures)["smartrecruiters-brightpath"];
type SmartRecruitersJobPayload = SmartRecruitersPayload["content"][number];
type WorkablePayload = (typeof connectorFixtures)["workable-harbor"];
type WorkableJobPayload = WorkablePayload["results"][number];

export interface NormalizedJobRecord {
  externalJobId: string;
  sourceType: SourceType;
  sourceCatalogId: string;
  company: string;
  title: string;
  location: string;
  workplaceType: WorkplaceModel;
  employmentType: string;
  descriptionRaw: string;
  responsibilities: string[];
  requirements: string[];
  preferredQualifications: string[];
  benefits: string[];
  techStack: string[];
  tags: string[];
  department?: string;
  team?: string;
  compensationMin?: number;
  compensationMax?: number;
  applyUrl: string;
  postedAt?: string;
  payload: unknown;
  sourceMetadata?: Record<string, unknown>;
}

function sourceTypeToApi(sourceType: PrismaSourceType): SourceType {
  return sourceType.toLowerCase() as SourceType;
}

function normalizeWorkplace(value?: string | null): WorkplaceModel {
  const normalized = value?.toLowerCase();
  if (normalized === "onsite" || normalized === "on-site") return "onsite";
  if (normalized === "hybrid") return "hybrid";
  return "remote";
}

function toLines(value: string | string[] | undefined | null): string[] {
  if (Array.isArray(value)) return value.map((line) => line.trim()).filter(Boolean);
  return String(value ?? "")
    .split(/\n+/)
    .map((line) => line.replace(/^[\-\u2022]\s*/, "").trim())
    .filter(Boolean);
}

function splitDescriptionIntoHighlights(description: string): string[] {
  return description
    .split(/[.!?]\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 24)
    .slice(0, 4);
}

async function loadFixture(catalog: SourceCatalog) {
  const fixtureKey = catalog.fixtureKey;
  if (!fixtureKey || !(fixtureKey in connectorFixtures)) {
    throw new Error(`Missing connector fixture for ${catalog.companyName}`);
  }

  return connectorFixtures[fixtureKey as keyof typeof connectorFixtures];
}

async function loadPayload(catalog: SourceCatalog): Promise<unknown> {
  const shouldUseFixtures = catalog.useFixtures || !catalog.boardUrl;

  if (shouldUseFixtures) {
    return loadFixture(catalog);
  }

  const response = await fetch(catalog.boardUrl!, {
    headers: { Accept: "application/json" },
    next: { revalidate: 0 },
  });

  if (!response.ok) {
    throw new Error(`Connector request failed for ${catalog.companyName}: ${response.status}`);
  }

  return response.json();
}

function normalizeGreenhouseJobs(catalog: SourceCatalog, payload: unknown): NormalizedJobRecord[] {
  const typedPayload = payload as GreenhousePayload;
  return (typedPayload.jobs ?? []).map((job: GreenhouseJobPayload) => ({
    externalJobId: String(job.id),
    sourceType: "greenhouse",
    sourceCatalogId: catalog.id,
    company: catalog.companyName,
    title: job.title,
    location: job.location?.name ?? "Remote",
    workplaceType: normalizeWorkplace(job.metadata?.workplaceType),
    employmentType: job.metadata?.employmentType ?? "full-time",
    descriptionRaw: job.content ?? "",
    responsibilities: splitDescriptionIntoHighlights(job.content ?? ""),
    requirements: [...(job.metadata?.requirements ?? [])],
    preferredQualifications: [...(((job.metadata as { preferredQualifications?: string[] } | undefined)?.preferredQualifications) ?? [])],
    benefits: [...(((job.metadata as { benefits?: string[] } | undefined)?.benefits) ?? [])],
    techStack: [...(job.metadata?.techStack ?? [])],
    tags: [...(job.metadata?.tags ?? [])],
    department: (job.metadata as { department?: string } | undefined)?.department,
    team: (job.metadata as { team?: string } | undefined)?.team,
    compensationMin: job.metadata?.minSalary,
    compensationMax: job.metadata?.maxSalary,
    applyUrl: job.absolute_url,
    postedAt: job.updated_at,
    payload: job,
    sourceMetadata: job.metadata,
  }));
}

function normalizeAshbyJobs(catalog: SourceCatalog, payload: unknown): NormalizedJobRecord[] {
  const typedPayload = payload as AshbyPayload;
  return (typedPayload.jobs ?? []).map((job: AshbyJobPayload) => ({
    externalJobId: job.id,
    sourceType: "ashby",
    sourceCatalogId: catalog.id,
    company: catalog.companyName,
    title: job.title,
    location: job.location ?? "Remote",
    workplaceType: normalizeWorkplace(job.workplaceType),
    employmentType: job.employmentType ?? "full-time",
    descriptionRaw: job.description ?? "",
    responsibilities: splitDescriptionIntoHighlights(job.description ?? ""),
    requirements: [...(job.requirements ?? [])],
    preferredQualifications: [...(((job as { preferredQualifications?: string[] }).preferredQualifications) ?? [])],
    benefits: [...(((job as { benefits?: string[] }).benefits) ?? [])],
    techStack: [...(job.techStack ?? [])],
    tags: [...(job.tags ?? [])],
    department: job.department,
    team: (job as { team?: string }).team,
    compensationMin: job.compensation?.min,
    compensationMax: job.compensation?.max,
    applyUrl: job.applyUrl,
    postedAt: job.updatedAt,
    payload: job,
    sourceMetadata: { compensationUnit: (job.compensation as { unit?: string } | undefined)?.unit },
  }));
}

function normalizeSmartRecruitersJobs(catalog: SourceCatalog, payload: unknown): NormalizedJobRecord[] {
  const typedPayload = payload as SmartRecruitersPayload;
  return (typedPayload.content ?? []).map((job: SmartRecruitersJobPayload) => ({
    externalJobId: job.id,
    sourceType: "smartrecruiters",
    sourceCatalogId: catalog.id,
    company: catalog.companyName,
    title: job.name,
    location: job.location?.remote
      ? "Remote"
      : [job.location?.city, job.location?.region].filter(Boolean).join(", "),
    workplaceType: normalizeWorkplace(job.metadata?.workplaceType),
    employmentType: job.typeOfEmployment ?? "full-time",
    descriptionRaw: job.jobAd?.sections?.jobDescription ?? "",
    responsibilities: splitDescriptionIntoHighlights(job.jobAd?.sections?.jobDescription ?? ""),
    requirements: toLines(job.jobAd?.sections?.qualifications),
    preferredQualifications: toLines((job.jobAd?.sections as { preferredQualifications?: string | string[] } | undefined)?.preferredQualifications),
    benefits: toLines((job.jobAd?.sections as { benefits?: string | string[] } | undefined)?.benefits),
    techStack: [...(job.metadata?.techStack ?? [])],
    tags: [...(job.metadata?.tags ?? [job.industry].filter(Boolean))],
    department: job.function,
    team: (job as { team?: string }).team,
    compensationMin: job.metadata?.minSalary,
    compensationMax: job.metadata?.maxSalary,
    applyUrl: job.ref,
    postedAt: job.releasedDate,
    payload: job,
    sourceMetadata: job.metadata,
  }));
}

function normalizeWorkableJobs(catalog: SourceCatalog, payload: unknown): NormalizedJobRecord[] {
  const typedPayload = payload as WorkablePayload;
  return (typedPayload.results ?? []).map((job: WorkableJobPayload) => ({
    externalJobId: job.shortcode,
    sourceType: "workable",
    sourceCatalogId: catalog.id,
    company: catalog.companyName,
    title: job.title,
    location: job.location?.location_str ?? "Remote",
    workplaceType: normalizeWorkplace(job.workplace_type),
    employmentType: job.employment_type ?? "full-time",
    descriptionRaw: job.description ?? "",
    responsibilities: splitDescriptionIntoHighlights(job.description ?? ""),
    requirements: [...(job.requirements ?? [])],
    preferredQualifications: [...(((job as { preferred_qualifications?: string[] }).preferred_qualifications) ?? [])],
    benefits: [...(((job as { benefits?: string[] }).benefits) ?? [])],
    techStack: [...(job.tech_stack ?? [])],
    tags: [...(job.tags ?? [])],
    department: (job as { department?: string }).department,
    team: (job as { team?: string }).team,
    compensationMin: job.salary?.min,
    compensationMax: job.salary?.max,
    applyUrl: job.application_url,
    postedAt: job.published,
    payload: job,
    sourceMetadata: { salaryUnit: job.salary?.unit },
  }));
}

export async function fetchNormalizedJobs(catalog: SourceCatalog): Promise<NormalizedJobRecord[]> {
  const payload = await loadPayload(catalog);

  switch (sourceTypeToApi(catalog.sourceType)) {
    case "greenhouse":
      return normalizeGreenhouseJobs(catalog, payload);
    case "ashby":
      return normalizeAshbyJobs(catalog, payload);
    case "smartrecruiters":
      return normalizeSmartRecruitersJobs(catalog, payload);
    case "workable":
      return normalizeWorkableJobs(catalog, payload);
    default:
      return [];
  }
}

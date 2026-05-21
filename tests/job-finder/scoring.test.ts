import { describe, expect, it } from "vitest";
import { matchAlertKeywords, scoreRelatedJob } from "@/lib/job-finder/scoring";
import type { SearchFilters, UserPreferences } from "@/lib/types";
import type { NormalizedJobRecord } from "@/lib/job-finder/connectors";

const profile: UserPreferences = {
  targetTitles: ["Product Manager", "Strategy Intern"],
  locations: ["Remote", "New York, NY"],
  workplaceModels: ["remote", "hybrid"],
  salaryRange: { min: 85000, max: 180000 },
  visaRequired: false,
  excludedCompanies: ["Blocked Inc"],
  industries: ["AI", "HealthTech", "Strategy"],
};

const filters: SearchFilters = {
  keywords: ["Product", "Intern"],
  locations: ["Remote"],
  workplaceTypes: ["remote"],
  salaryRange: { min: 100000, max: 180000 },
  industries: ["AI"],
  excludedCompanies: [],
};

const job: NormalizedJobRecord = {
  externalJobId: "job-1",
  sourceType: "ashby",
  sourceCatalogId: "catalog-1",
  company: "Northstar AI",
  title: "Product Manager",
  location: "Remote",
  workplaceType: "remote",
  employmentType: "Full-time",
  descriptionRaw: "Build AI workflow software and support internship program planning.",
  responsibilities: ["Drive product planning", "Coordinate stakeholder updates"],
  requirements: ["3+ years PM experience"],
  preferredQualifications: ["Experience with AI workflows"],
  benefits: ["Flexible hybrid schedule"],
  techStack: ["TypeScript"],
  tags: ["AI", "B2B SaaS"],
  department: "Product",
  team: "Core",
  compensationMin: 130000,
  compensationMax: 160000,
  applyUrl: "https://example.com/apply",
  postedAt: new Date().toISOString(),
  payload: {},
};

describe("alert retrieval and related-job scoring", () => {
  it("matches keywords in the title and produces a strong deterministic score", () => {
    const retrieval = matchAlertKeywords(job, filters);
    expect(retrieval).not.toBeNull();
    expect(retrieval?.titleHit).toBe(true);
    const result = scoreRelatedJob(job, filters, profile, retrieval!);
    expect(result.finalScore).toBeGreaterThan(70);
    expect(["A", "B"]).toContain(result.grade);
  });

  it("matches description-only keywords for wildcard retrieval", () => {
    const retrieval = matchAlertKeywords(
      { ...job, title: "Operations Analyst", descriptionRaw: "Join our internship cohort supporting AI operations." },
      { ...filters, keywords: ["Intern"] }
    );
    expect(retrieval).not.toBeNull();
    expect(retrieval?.titleHit).toBe(false);
    expect(retrieval?.descriptionHit).toBe(true);
    expect(retrieval?.keywordHits).toEqual(["Intern"]);
  });

  it("excludes blocked companies from retrieval entirely", () => {
    const retrieval = matchAlertKeywords(
      { ...job, company: "Blocked Inc" },
      { ...filters, excludedCompanies: ["Blocked Inc"] }
    );
    expect(retrieval).toBeNull();
  });

  it("downranks non-remote roles instead of dropping them", () => {
    const retrieval = matchAlertKeywords(
      { ...job, title: "Product Intern", workplaceType: "onsite", location: "San Francisco, CA" },
      filters
    );
    expect(retrieval).not.toBeNull();
    const result = scoreRelatedJob(
      { ...job, title: "Product Intern", workplaceType: "onsite", location: "San Francisco, CA" },
      filters,
      profile,
      retrieval!
    );
    expect(result.eligibilityScore).toBeLessThan(70);
  });
});

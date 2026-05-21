import { afterEach, describe, expect, it } from "vitest";
import { generateTailoredPackage, parseResumeToStructuredData, rankJobWithResume } from "@/lib/job-finder/ai";
import { matchAlertKeywords, scoreRelatedJob } from "@/lib/job-finder/scoring";
import type { NormalizedJobRecord } from "@/lib/job-finder/connectors";
import type { SearchFilters, UserPreferences } from "@/lib/types";

const originalApiKey = process.env.OPENAI_API_KEY;

const profile: UserPreferences = {
  targetTitles: ["Product Manager", "Strategy Intern"],
  locations: ["Remote", "New York, NY"],
  workplaceModels: ["remote", "hybrid"],
  salaryRange: { min: 85000, max: 180000 },
  visaRequired: false,
  excludedCompanies: [],
  industries: ["AI", "HealthTech", "Strategy"],
};

const filters: SearchFilters = {
  keywords: ["Product", "Intern"],
  locations: ["Remote"],
  workplaceTypes: ["remote", "hybrid"],
  salaryRange: { min: 85000, max: 180000 },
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
  descriptionRaw: "Build AI workflow software, collaborate with stakeholders, and ship product analytics for automation.",
  responsibilities: ["Own product planning", "Partner with engineering"],
  requirements: ["3+ years PM experience", "Strong stakeholder communication"],
  preferredQualifications: ["Experience in AI tooling"],
  benefits: ["Remote-first team"],
  techStack: ["TypeScript", "Postgres", "OpenAI API"],
  tags: ["AI", "B2B SaaS"],
  department: "Product",
  team: "Core Product",
  compensationMin: 130000,
  compensationMax: 160000,
  applyUrl: "https://example.com/apply",
  postedAt: new Date().toISOString(),
  payload: {},
};

afterEach(() => {
  if (originalApiKey === undefined) {
    delete process.env.OPENAI_API_KEY;
  } else {
    process.env.OPENAI_API_KEY = originalApiKey;
  }
});

describe("resume parsing and heuristic AI ranking", () => {
  it("parses resume text into structured data without an API key", async () => {
    delete process.env.OPENAI_API_KEY;
    const parsed = await parseResumeToStructuredData(`Jane Candidate\nProduct strategist with SQL, Python, analytics, stakeholder management, and research experience.\nMBA, State University`);

    expect(parsed.model).toBe("heuristic-resume-parser");
    expect(parsed.data.skills).toEqual(expect.arrayContaining(["SQL", "Python", "Analytics"]));
    expect(parsed.data.education.join(" ")).toContain("University");
  });

  it("produces ranked AI-style output from a parsed resume without an API key", async () => {
    delete process.env.OPENAI_API_KEY;
    const parsed = await parseResumeToStructuredData(`Jane Candidate\nProduct strategist with SQL, TypeScript, analytics, and stakeholder experience.\nMBA`);
    const retrieval = matchAlertKeywords(job, filters);
    expect(retrieval).not.toBeNull();
    const deterministic = scoreRelatedJob(job, filters, profile, retrieval!);

    const ranked = await rankJobWithResume({
      parsedResume: parsed.data,
      job,
      filters,
      profile,
      deterministic,
      retrieval: retrieval!,
    });

    expect(ranked.model).toBe("heuristic-job-matcher");
    expect(ranked.data.aiMatchScore).toBeGreaterThan(60);
    expect(ranked.data.summary.length).toBeGreaterThan(10);
    expect(Array.isArray(ranked.data.strengths)).toBe(true);
  });

  it("generates a tailored resume and cover letter package without an API key", async () => {
    delete process.env.OPENAI_API_KEY;
    const parsed = await parseResumeToStructuredData(`Jane Candidate\nConsulting associate who led analytics projects, stakeholder updates, and roadmap recommendations.\nSQL\nMBA`);
    const tailored = await generateTailoredPackage({
      parsedResume: parsed.data,
      job,
      resumeFeedback: "Make the resume bullets more metrics-driven.",
      coverLetterFeedback: "Emphasize product planning and stakeholder collaboration.",
    });

    expect(tailored.model).toBe("heuristic-tailoring");
    expect(tailored.resume.bullets.length).toBeGreaterThan(0);
    expect(tailored.resume.bullets[0].rewrite).toContain("Did ");
    expect(tailored.resume.bullets[0].rewrite).toContain("resulted");
    expect(tailored.coverLetter.body.length).toBeGreaterThan(1);
  });
});

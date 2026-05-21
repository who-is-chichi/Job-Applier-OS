import { describe, expect, it } from "vitest";
import { fetchNormalizedJobs } from "@/lib/job-finder/connectors";
import { defaultSourceCatalogSeed } from "@/lib/job-finder/fixtures";

describe("connector normalization", () => {
  it("normalizes greenhouse fixtures", async () => {
    const catalog = {
      id: "greenhouse-1",
      companyName: "Brightpath Health",
      sourceType: "GREENHOUSE",
      boardToken: "brightpath-health",
      boardUrl: "https://example.com",
      companyDomain: "brightpathhealth.example",
      enabled: true,
      priority: 1,
      useFixtures: true,
      fixtureKey: "greenhouse-brightpath",
      metadata: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as const;

    const jobs = await fetchNormalizedJobs(catalog as never);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      sourceType: "greenhouse",
      company: "Brightpath Health",
      workplaceType: "hybrid",
    });
  });

  it("normalizes all seeded connectors", async () => {
    // Only test fixture-backed ATS connectors (not aggregator entries which have no fixtures)
    const atsSeed = defaultSourceCatalogSeed.filter((seed) => seed.fixtureKey !== "");

    const jobsBySource = await Promise.all(
      atsSeed.map((seed, index) =>
        fetchNormalizedJobs({
          id: `catalog-${index}`,
          companyName: seed.companyName,
          sourceType: seed.sourceType.toUpperCase(),
          boardToken: seed.boardToken ?? null,
          boardUrl: seed.boardUrl ?? null,
          companyDomain: seed.companyDomain ?? null,
          enabled: seed.enabled,
          priority: seed.priority,
          useFixtures: true,
          fixtureKey: seed.fixtureKey,
          metadata: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as never)
      )
    );

    expect(jobsBySource.flat().length).toBeGreaterThanOrEqual(8);
    expect(jobsBySource.every((jobs) => jobs.length > 0)).toBe(true);
  });
});

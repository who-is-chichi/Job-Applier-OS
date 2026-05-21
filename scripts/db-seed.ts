import { PrismaClient, SourceType } from "@prisma/client";
import {
  defaultCandidateProfileSeed,
  defaultSourceCatalogSeed,
  defaultUserSeed,
} from "@/lib/job-finder/fixtures";

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.upsert({
    where: { email: defaultUserSeed.email },
    update: { name: defaultUserSeed.name },
    create: {
      email: defaultUserSeed.email,
      name: defaultUserSeed.name,
    },
  });

  await prisma.candidateProfile.upsert({
    where: { userId: user.id },
    update: {
      targetTitles: defaultCandidateProfileSeed.targetTitles,
      preferredLocations: defaultCandidateProfileSeed.preferredLocations,
      workplaceTypes: defaultCandidateProfileSeed.workplaceTypes,
      salaryMin: defaultCandidateProfileSeed.salaryMin,
      salaryMax: defaultCandidateProfileSeed.salaryMax,
      visaRequired: defaultCandidateProfileSeed.visaRequired,
      excludedCompanies: defaultCandidateProfileSeed.excludedCompanies,
      industries: defaultCandidateProfileSeed.industries,
    },
    create: {
      userId: user.id,
      targetTitles: defaultCandidateProfileSeed.targetTitles,
      preferredLocations: defaultCandidateProfileSeed.preferredLocations,
      workplaceTypes: defaultCandidateProfileSeed.workplaceTypes,
      salaryMin: defaultCandidateProfileSeed.salaryMin,
      salaryMax: defaultCandidateProfileSeed.salaryMax,
      visaRequired: defaultCandidateProfileSeed.visaRequired,
      excludedCompanies: defaultCandidateProfileSeed.excludedCompanies,
      industries: defaultCandidateProfileSeed.industries,
    },
  });

  for (const source of defaultSourceCatalogSeed) {
    await prisma.sourceCatalog.upsert({
      where: {
        companyName_sourceType: {
          companyName: source.companyName,
          sourceType: source.sourceType.toUpperCase() as SourceType,
        },
      },
      update: {
        boardToken: source.boardToken,
        boardUrl: source.boardUrl,
        companyDomain: source.companyDomain,
        enabled: source.enabled,
        priority: source.priority,
        useFixtures: source.useFixtures,
        fixtureKey: source.fixtureKey,
        metadata: source.metadata as never,
      },
      create: {
        companyName: source.companyName,
        sourceType: source.sourceType.toUpperCase() as SourceType,
        boardToken: source.boardToken,
        boardUrl: source.boardUrl,
        companyDomain: source.companyDomain,
        enabled: source.enabled,
        priority: source.priority,
        useFixtures: source.useFixtures,
        fixtureKey: source.fixtureKey,
        metadata: source.metadata as never,
      },
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

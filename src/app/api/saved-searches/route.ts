import { NextResponse } from "next/server";
import { z } from "zod";
import { createSavedSearch, listSavedSearches } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";
import type { SavedSearchFormData } from "@/lib/types";

export const dynamic = "force-dynamic";

const savedSearchSchema = z.object({
  title: z.string().min(1),
  keywords: z.array(z.string()).min(1),
  locations: z.array(z.string()).default([]),
  workplaceTypes: z.array(z.enum(["remote", "hybrid", "onsite"])).min(1),
  salaryRange: z.object({ min: z.number(), max: z.number() }).optional(),
  industries: z.array(z.string()).default([]),
  excludedCompanies: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
  resumeId: z.string().nullable().optional(),
});

export async function GET() {
  logger.info("GET /api/saved-searches");
  const searches = await listSavedSearches();
  return NextResponse.json(searches);
}

export async function POST(request: Request) {
  logger.info("POST /api/saved-searches");
  const json = await request.json();
  const body = savedSearchSchema.parse(json) as SavedSearchFormData;
  const created = await createSavedSearch(body);
  logger.info("Saved search created", { id: created.id, title: created.title });
  return NextResponse.json(created, { status: 201 });
}

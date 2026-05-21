import { NextResponse } from "next/server";
import { listJobs } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const saved = searchParams.get("saved");
  const dismissed = searchParams.get("dismissed");
  const alertId = searchParams.get("alertId") ?? undefined;
  const sortBy = (searchParams.get("sort") ?? "ai_match") as "ai_match" | "recent";

  logger.info("GET /api/jobs", { query: Object.fromEntries(searchParams) });

  const jobs = await listJobs({
    alertId,
    sortBy,
    saved: saved === null ? undefined : saved === "true",
    dismissed: dismissed === null ? undefined : dismissed === "true",
  });

  return NextResponse.json(jobs);
}

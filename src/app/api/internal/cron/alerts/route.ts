import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { runDueSavedSearches } from "@/lib/job-finder/service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = request.headers.get("x-cron-secret");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  logger.info("POST /api/internal/cron/alerts");
  const runs = await runDueSavedSearches();
  return NextResponse.json({ processedRuns: runs.length, runs });
}

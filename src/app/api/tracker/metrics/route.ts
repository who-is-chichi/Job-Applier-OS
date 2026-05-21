import { NextResponse } from "next/server";
import { getTrackerMetrics } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  logger.info("GET /api/tracker/metrics");
  return NextResponse.json(await getTrackerMetrics());
}

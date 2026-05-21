import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { listSearchRuns } from "@/lib/job-finder/service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  logger.info("GET /api/saved-searches/:id/runs", { id: params.id });
  const runs = await listSearchRuns(params.id);
  return NextResponse.json(runs);
}

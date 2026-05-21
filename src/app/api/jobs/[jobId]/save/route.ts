import { NextResponse } from "next/server";
import { setJobSaved } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { jobId: string } }
) {
  const { jobId } = params;
  logger.info("POST /api/jobs/:jobId/save", { jobId });

  const updated = await setJobSaved(jobId);
  logger.info("Job saved state toggled", updated);

  return NextResponse.json(updated);
}

import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { setJobDismissed } from "@/lib/job-finder/service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { jobId: string } }
) {
  logger.info("POST /api/jobs/:jobId/dismiss", { jobId: params.jobId });
  const updated = await setJobDismissed(params.jobId);
  return NextResponse.json(updated);
}

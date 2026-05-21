import { NextResponse } from "next/server";
import { getJobDetail } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { jobId: string } }
) {
  const { jobId } = params;
  logger.info("GET /api/jobs/:jobId", { jobId });

  const job = await getJobDetail(jobId);
  if (!job) {
    logger.warn("Job not found", { jobId });
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json(job);
}

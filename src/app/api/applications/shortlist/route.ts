import { NextResponse } from "next/server";
import { shortlistJob } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json()) as { jobId?: string };
  if (!body.jobId) {
    return NextResponse.json({ error: "jobId is required" }, { status: 400 });
  }

  logger.info("POST /api/applications/shortlist", { jobId: body.jobId });
  const application = await shortlistJob(body.jobId);
  return NextResponse.json(application, { status: 201 });
}

import { NextResponse } from "next/server";
import { listApplications, shortlistJob } from "@/lib/job-finder/service";
import type { ApplicationStage } from "@/lib/types";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stage = searchParams.get("stage") as ApplicationStage | null;

  logger.info("GET /api/applications", { stage });

  let apps = await listApplications();
  if (stage) {
    apps = apps.filter((a) => a.status === stage);
  }

  return NextResponse.json(apps);
}

export async function POST(request: Request) {
  logger.info("POST /api/applications");

  const body = (await request.json()) as { jobId?: string };
  if (!body.jobId) {
    return NextResponse.json({ error: "jobId is required" }, { status: 400 });
  }
  const application = await shortlistJob(body.jobId);
  logger.info("Application shortlisted", { id: application.id, company: application.company });

  return NextResponse.json(application, { status: 201 });
}

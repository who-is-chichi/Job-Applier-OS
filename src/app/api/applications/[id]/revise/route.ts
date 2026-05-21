import { NextResponse } from "next/server";
import { requestApplicationRevision } from "@/lib/job-finder/service";
import type { PackageRevisionPayload } from "@/lib/types";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const body = (await request.json()) as PackageRevisionPayload;
  logger.info("POST /api/applications/:id/revise", { id: params.id });
  const application = await requestApplicationRevision(params.id, body);
  return NextResponse.json(application);
}

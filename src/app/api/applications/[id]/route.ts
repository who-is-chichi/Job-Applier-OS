import { NextResponse } from "next/server";
import { getApplicationDetail } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  logger.info("GET /api/applications/:id", { id: params.id });
  const application = await getApplicationDetail(params.id);
  if (!application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }
  return NextResponse.json(application);
}

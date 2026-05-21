import { NextResponse } from "next/server";
import { approveApplicationPackage } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: { id: string } }
) {
  logger.info("POST /api/applications/:id/review", { id: params.id });
  const application = await approveApplicationPackage(params.id);
  return NextResponse.json(application);
}

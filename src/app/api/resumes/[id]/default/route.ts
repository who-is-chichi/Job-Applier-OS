import { NextResponse } from "next/server";
import { setDefaultResume } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  logger.info("PATCH /api/resumes/:id/default", { id: params.id });
  const resume = await setDefaultResume(params.id);
  return NextResponse.json(resume);
}

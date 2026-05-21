import { NextResponse } from "next/server";
import type { ApplicationStage } from "@/lib/types";
import { updateApplicationStage } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  logger.info("PATCH /api/applications/:id/stage", { id });

  const body = (await request.json()) as { stage: ApplicationStage };
  const updated = await updateApplicationStage(id, body.stage);
  logger.info("Application stage updated", { id, stage: body.stage });

  return NextResponse.json(updated);
}

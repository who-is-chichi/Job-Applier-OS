import { NextResponse } from "next/server";
import { deleteResume } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  logger.info("DELETE /api/resumes/:id", { id: params.id });
  await deleteResume(params.id);
  return NextResponse.json({ deleted: true });
}

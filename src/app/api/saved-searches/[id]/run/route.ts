import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { enqueueSavedSearchRun } from "@/lib/job-finder/service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const trigger = (new URL(request.url).searchParams.get("trigger") ?? "manual") as
    | "manual"
    | "manual_create"
    | "scheduled";

  logger.info("POST /api/saved-searches/:id/run", { id: params.id, trigger });
  const run = await enqueueSavedSearchRun(params.id, trigger);
  return NextResponse.json(run, { status: 202 });
}

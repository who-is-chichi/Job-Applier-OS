import { NextResponse } from "next/server";
import { deleteSavedSearch, updateSavedSearch } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  logger.info("PATCH /api/saved-searches/:id", { id });

  const body = (await request.json()) as { enabled?: boolean };
  const updated = await updateSavedSearch(id, body);

  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  logger.info("DELETE /api/saved-searches/:id", { id });

  await deleteSavedSearch(id);
  logger.info("Saved search deleted", { id });

  return NextResponse.json({ deleted: true });
}

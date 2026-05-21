import { NextResponse } from "next/server";
import { listSavedSearches, updateSavedSearch } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  logger.info("PATCH /api/saved-searches/:id/toggle", { id });

  const searches = await listSavedSearches();
  const search = searches.find((item) => item.id === id);
  if (!search) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const updated = await updateSavedSearch(id, { enabled: !search.enabled });
  logger.info("Saved search toggled", { id, enabled: updated?.enabled });

  return NextResponse.json(updated);
}

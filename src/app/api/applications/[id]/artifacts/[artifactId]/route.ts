import { NextResponse } from "next/server";
import { getArtifactDownload } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { id: string; artifactId: string } }
) {
  logger.info("GET /api/applications/:id/artifacts/:artifactId", params);
  const artifact = await getArtifactDownload(params.id, params.artifactId);
  if (!artifact) {
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(artifact.body), {
    headers: {
      "Content-Type": artifact.mimeType,
      "Content-Disposition": `inline; filename="${artifact.filename}"`,
    },
  });
}

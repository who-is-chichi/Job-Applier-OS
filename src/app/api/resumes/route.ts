import { NextResponse } from "next/server";
import { listResumes, uploadResume } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  logger.info("GET /api/resumes");
  const resumes = await listResumes();
  return NextResponse.json(resumes);
}

export async function POST(request: Request) {
  logger.info("POST /api/resumes");
  const formData = await request.formData();
  const file = formData.get("file");
  const name = String(formData.get("name") ?? "");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  try {
    const resume = await uploadResume({ name, file });
    return NextResponse.json(resume, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

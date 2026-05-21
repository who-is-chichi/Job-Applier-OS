import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import {
  getCandidateProfileView,
  upsertCandidateProfile,
} from "@/lib/job-finder/service";

export const dynamic = "force-dynamic";

export async function GET() {
  logger.info("GET /api/candidate-profile");
  const profile = await getCandidateProfileView();
  return NextResponse.json(profile);
}

export async function POST(request: Request) {
  logger.info("POST /api/candidate-profile");
  const body = await request.json();
  const profile = await upsertCandidateProfile(body);
  return NextResponse.json(profile);
}

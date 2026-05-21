import { notFound } from "next/navigation";
import { getJobDetail } from "@/lib/job-finder/service";
import { JobDetailClient } from "./JobDetailClient";

interface PageProps {
  params: { jobId: string };
}

export const dynamic = "force-dynamic";

export default async function JobDetailPage({ params }: PageProps) {
  const job = await getJobDetail(params.jobId);
  if (!job) notFound();
  return <JobDetailClient job={job} />;
}

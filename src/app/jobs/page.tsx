import { listJobs } from "@/lib/job-finder/service";
import { JobFeedClient } from "./JobFeedClient";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const jobs = await listJobs({ dismissed: false });
  return <JobFeedClient initialJobs={jobs} />;
}

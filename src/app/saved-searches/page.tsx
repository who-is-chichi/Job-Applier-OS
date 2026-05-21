import { listResumes, listSavedSearches } from "@/lib/job-finder/service";
import { SavedSearchesClient } from "./SavedSearchesClient";

export const dynamic = "force-dynamic";

export default async function SavedSearchesPage() {
  const [searches, resumes] = await Promise.all([listSavedSearches(), listResumes()]);
  return <SavedSearchesClient initialSearches={searches} initialResumes={resumes} />;
}

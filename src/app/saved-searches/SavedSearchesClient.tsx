"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ResumeRecord, SavedSearch, SavedSearchFormData, WorkplaceModel } from "@/lib/types";
import { ChipInput } from "@/components/custom/ChipInput";
import { Icon } from "@/components/custom/Icon";
import { RelativeTime } from "@/components/custom/RelativeTime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn, formatDate, formatSalaryRange } from "@/lib/utils";

interface SavedSearchesClientProps {
  initialSearches: SavedSearch[];
  initialResumes: ResumeRecord[];
}

const WORKPLACE_OPTIONS: Array<{ value: WorkplaceModel; label: string }> = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

const STATUS_COLOR: Record<SavedSearch["status"], string> = {
  stable: "bg-tertiary-container/30 text-on-tertiary-container",
  learning: "bg-secondary-container text-on-secondary-container",
  paused: "bg-surface-container-high text-on-surface-variant",
  running: "bg-primary/10 text-primary",
  failed: "bg-error-container text-on-error-container",
};

function emptyForm(defaultResumeId?: string | null): SavedSearchFormData {
  return {
    title: "",
    keywords: [],
    locations: [],
    workplaceTypes: ["remote", "hybrid"],
    salaryRange: { min: 85000, max: 180000 },
    industries: [],
    excludedCompanies: [],
    enabled: true,
    resumeId: defaultResumeId ?? null,
  };
}

export function SavedSearchesClient({ initialSearches, initialResumes }: SavedSearchesClientProps) {
  const router = useRouter();
  const defaultResumeId = initialResumes.find((resume) => resume.isDefault)?.id ?? null;
  const [searches, setSearches] = useState<SavedSearch[]>(initialSearches);
  const [resumes, setResumes] = useState<ResumeRecord[]>(initialResumes);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<SavedSearchFormData>(emptyForm(defaultResumeId));
  const [submitting, setSubmitting] = useState(false);
  const [runningSearchId, setRunningSearchId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const activeCount = searches.filter((search) => search.enabled).length;
  const totalRelated = searches.reduce((sum, search) => sum + search.relatedJobsCount, 0);
  const totalRecommended = searches.reduce((sum, search) => sum + search.recommendedJobsCount, 0);
  const avgRelevance = searches.length > 0
    ? Math.round(searches.reduce((sum, search) => sum + search.relevanceScore, 0) / searches.length)
    : 0;

  const stats = useMemo(() => ([
    { label: "Active Alerts", value: `${activeCount} / ${searches.length}`, icon: "saved_search" },
    { label: "Related Jobs", value: `${totalRelated}`, icon: "work" },
    { label: "Recommended", value: `${totalRecommended}`, icon: "insights" },
    { label: "Avg. AI Match", value: `${avgRelevance}%`, icon: "star" },
  ]), [activeCount, avgRelevance, searches.length, totalRecommended, totalRelated]);

  async function refreshSearches() {
    const [searchResponse, resumeResponse] = await Promise.all([
      fetch("/api/saved-searches", { cache: "no-store" }),
      fetch("/api/resumes", { cache: "no-store" }),
    ]);
    const [searchData, resumeData] = await Promise.all([
      searchResponse.json() as Promise<SavedSearch[]>,
      resumeResponse.json() as Promise<ResumeRecord[]>,
    ]);
    setSearches(searchData);
    setResumes(resumeData);
  }

  async function pollSearch(searchId: string) {
    for (let index = 0; index < 12; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const [searchResponse, resumeResponse] = await Promise.all([
        fetch("/api/saved-searches", { cache: "no-store" }),
        fetch("/api/resumes", { cache: "no-store" }),
      ]);
      const [searchData, resumeData] = await Promise.all([
        searchResponse.json() as Promise<SavedSearch[]>,
        resumeResponse.json() as Promise<ResumeRecord[]>,
      ]);
      setSearches(searchData);
      setResumes(resumeData);
      const search = searchData.find((item) => item.id === searchId);
      if (search && search.latestRunStatus !== "pending" && search.latestRunStatus !== "running") {
        return;
      }
    }
  }

  async function handleToggle(id: string, enabled: boolean) {
    setMutationError(null);
    const response = await fetch(`/api/saved-searches/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) {
      setMutationError("Unable to update the alert right now. Try again.");
      return;
    }
    const updated = await response.json() as SavedSearch;
    setSearches((prev) => prev.map((search) => (search.id === id ? updated : search)));
    router.refresh();
  }

  async function handleDelete(id: string) {
    setMutationError(null);
    const response = await fetch(`/api/saved-searches/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setMutationError("Unable to delete the alert right now. Try again.");
      return;
    }
    setSearches((prev) => prev.filter((search) => search.id !== id));
    router.refresh();
  }

  async function handleRunNow(id: string, trigger: "manual" | "manual_create" = "manual") {
    setRunningSearchId(id);
    setMutationError(null);
    try {
      const response = await fetch(`/api/saved-searches/${id}/run?trigger=${trigger}`, { method: "POST" });
      if (!response.ok) {
        setMutationError("Unable to start the alert run right now. Try again.");
        return;
      }
      await refreshSearches();
      await pollSearch(id);
      router.refresh();
    } finally {
      setRunningSearchId(null);
    }
  }

  async function handleCreateSearch() {
    if (!form.title.trim() || form.keywords.length === 0 || form.workplaceTypes.length === 0) return;
    setSubmitting(true);
    setMutationError(null);

    try {
      const response = await fetch("/api/saved-searches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          title: form.title.trim(),
          salaryRange:
            form.salaryRange && form.salaryRange.min <= form.salaryRange.max
              ? form.salaryRange
              : undefined,
        }),
      });
      if (!response.ok) {
        setMutationError("Unable to save the alert right now. Try again.");
        return;
      }
      const created = await response.json() as SavedSearch;
      await refreshSearches();
      setDialogOpen(false);
      setForm(emptyForm(defaultResumeId));
      await handleRunNow(created.id, "manual_create");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  function toggleWorkplaceType(workplaceType: WorkplaceModel) {
    setForm((prev) => ({
      ...prev,
      workplaceTypes: prev.workplaceTypes.includes(workplaceType)
        ? prev.workplaceTypes.filter((item) => item !== workplaceType)
        : [...prev.workplaceTypes, workplaceType],
    }));
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-black text-on-surface">Saved Alerts</h1>
          <p className="text-on-surface-variant mt-1 text-sm">
            Alerts now pull every related job, then rank the best results against your selected resume.
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger className="flex items-center gap-2 px-4 py-2.5 cta-gradient text-white font-bold rounded-xl hover:opacity-90 transition-opacity text-sm">
            <Icon name="add" size={18} />
            Create Alert
          </DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>Create Job Alert</DialogTitle>
            </DialogHeader>

            <div className="grid md:grid-cols-2 gap-5 pt-2">
              <div className="md:col-span-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Alert Name</label>
                <Input value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} placeholder="e.g. Product + Strategy NYC" />
              </div>

              <div className="md:col-span-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Keywords</label>
                <ChipInput value={form.keywords} onChange={(keywords) => setForm((prev) => ({ ...prev, keywords }))} placeholder="Intern, Associate, Product..." />
              </div>

              <div className="md:col-span-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Resume</label>
                <select
                  value={form.resumeId ?? ""}
                  onChange={(event) => setForm((prev) => ({ ...prev, resumeId: event.target.value || null }))}
                  className="w-full rounded-xl border border-outline-variant/30 bg-background px-3 py-2 text-sm text-on-surface"
                >
                  <option value="">Use default / no resume</option>
                  {resumes.map((resume) => (
                    <option key={resume.id} value={resume.id}>{resume.name} {resume.isDefault ? "(default)" : ""}</option>
                  ))}
                </select>
                <p className="text-xs text-on-surface-variant mt-1">No resume means the alert still pulls related jobs, but AI ranking is skipped.</p>
              </div>

              <div className="md:col-span-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Locations</label>
                <ChipInput value={form.locations} onChange={(locations) => setForm((prev) => ({ ...prev, locations }))} placeholder="Remote, New York, San Francisco..." />
              </div>

              <div>
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Workplace Types</label>
                <div className="flex flex-wrap gap-2">
                  {WORKPLACE_OPTIONS.map((option) => (
                    <button key={option.value} type="button" onClick={() => toggleWorkplaceType(option.value)} className={cn("px-3 py-2 rounded-full text-xs font-bold transition-colors", form.workplaceTypes.includes(option.value) ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant")}>
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Salary Floor</label>
                <Input type="number" value={form.salaryRange?.min ?? ""} onChange={(event) => setForm((prev) => ({ ...prev, salaryRange: { min: Number(event.target.value || 0), max: prev.salaryRange?.max ?? 0 } }))} />
              </div>

              <div>
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Salary Ceiling</label>
                <Input type="number" value={form.salaryRange?.max ?? ""} onChange={(event) => setForm((prev) => ({ ...prev, salaryRange: { min: prev.salaryRange?.min ?? 0, max: Number(event.target.value || 0) } }))} />
              </div>

              <div className="md:col-span-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Industries</label>
                <ChipInput value={form.industries} onChange={(industries) => setForm((prev) => ({ ...prev, industries }))} placeholder="HealthTech, AI, FinTech..." />
              </div>

              <div className="md:col-span-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-primary block mb-2">Excluded Companies</label>
                <ChipInput value={form.excludedCompanies} onChange={(excludedCompanies) => setForm((prev) => ({ ...prev, excludedCompanies }))} placeholder="Companies to skip" />
              </div>

              <div className="md:col-span-2 flex items-center justify-between rounded-xl bg-surface-container p-4">
                <div>
                  <p className="text-sm font-bold text-on-surface">Alert Enabled</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">Alerts run every 8 hours. Saving this alert queues the first run immediately.</p>
                </div>
                <Switch checked={form.enabled} onCheckedChange={(enabled) => setForm((prev) => ({ ...prev, enabled }))} />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-4">
              <div className="text-xs text-on-surface-variant">
                {form.salaryRange ? `Target compensation: ${formatSalaryRange(form.salaryRange.min, form.salaryRange.max)}` : "Compensation range optional"}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleCreateSearch} disabled={submitting || !form.title.trim() || form.keywords.length === 0 || form.workplaceTypes.length === 0} className="cta-gradient text-white border-0 hover:opacity-90">
                  {submitting ? "Saving..." : "Save Alert"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {mutationError ? (
        <div role="alert" className="mb-6 rounded-xl border border-error/20 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {mutationError}
        </div>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/10">
            <div className="flex items-center gap-2 mb-1">
              <Icon name={stat.icon} size={16} className="text-primary" />
              <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{stat.label}</p>
            </div>
            <p className="text-xl font-black text-on-surface">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {searches.length === 0 ? (
          <div className="lg:col-span-2 bg-surface-container-lowest rounded-xl p-10 border border-dashed border-outline-variant/30 text-center">
            <p className="text-lg font-black text-on-surface">No alerts yet</p>
            <p className="text-sm text-on-surface-variant mt-1">Create your first wildcard alert to start collecting related jobs.</p>
          </div>
        ) : searches.map((search) => (
          <div key={search.id} className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/10 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-lg font-black text-on-surface">{search.title}</p>
                  <Badge className={cn("text-[10px] font-bold uppercase border-0", STATUS_COLOR[search.status])}>{search.status}</Badge>
                </div>
                <p className="text-xs text-on-surface-variant mt-1">{search.relatedJobsCount} related jobs  {search.recommendedJobsCount} recommended  {search.newMatchesCount} new</p>
                <p className="text-xs text-on-surface-variant mt-1">Resume: {search.resumeName ?? "None selected"}</p>
              </div>
              <Switch checked={search.enabled} onCheckedChange={(enabled) => handleToggle(search.id, enabled)} aria-label={`Toggle ${search.title}`} />
            </div>

            <div className="flex flex-wrap gap-1.5 mt-3">
              {search.tags.map((tag) => (
                <Badge key={tag} variant="outline" className="text-[10px] font-bold uppercase tracking-wide border-outline-variant/30 text-on-surface-variant">{tag}</Badge>
              ))}
              {search.sources.map((source) => (
                <Badge key={`${search.id}-${source}`} variant="outline" className="text-[10px] font-bold uppercase tracking-wide border-primary/20 text-primary">{source}</Badge>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
              <div className="rounded-xl bg-surface-container p-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Last Run</p>
                <p className="text-sm font-bold text-on-surface mt-1"><RelativeTime isoDate={search.lastRun} emptyLabel="Never" /></p>
              </div>
              <div className="rounded-xl bg-surface-container p-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Next Run</p>
                <p className="text-sm font-bold text-on-surface mt-1"><RelativeTime isoDate={search.nextRun} emptyLabel="Pending" /></p>
              </div>
            </div>

            <div className="mt-4 text-[11px] text-on-surface-variant">
              {search.lastRun ? `Updated ${formatDate(search.lastRun)}` : "Awaiting first sync"}
            </div>

            <div className="flex items-center justify-between mt-4 pt-4 border-t border-outline-variant/10">
              <div className="text-[11px] text-on-surface-variant">{search.rankedJobsCount} AI-ranked  {search.relevanceScore}% average</div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => handleDelete(search.id)} className="border-outline-variant/30">Delete</Button>
                <Button onClick={() => handleRunNow(search.id)} disabled={runningSearchId === search.id} className="cta-gradient text-white border-0 hover:opacity-90">
                  {runningSearchId === search.id ? "Syncing..." : "Run Now"}
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

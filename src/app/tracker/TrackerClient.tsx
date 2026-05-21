"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
} from "@dnd-kit/core";
import type { Application, ApplicationDetail, ApplicationStage, TrackerMetrics } from "@/lib/types";
import { KanbanColumn } from "@/components/custom/KanbanColumn";
import { KanbanCard } from "@/components/custom/KanbanCard";
import { Icon } from "@/components/custom/Icon";
import { applicationStageLabel, formatDate } from "@/lib/utils";

const STAGES: ApplicationStage[] = [
  "shortlisted",
  "tailored",
  "ready_to_apply",
  "applied",
];

interface TrackerClientProps {
  initialApplications: Application[];
  initialMetrics: TrackerMetrics;
}

export function TrackerClient({ initialApplications, initialMetrics }: TrackerClientProps) {
  const [applications, setApplications] = useState<Application[]>(initialApplications);
  const [activeApp, setActiveApp] = useState<Application | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, ApplicationDetail>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [resumeFeedback, setResumeFeedback] = useState<Record<string, string>>({});
  const [coverLetterFeedback, setCoverLetterFeedback] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  useEffect(() => {
    const interval = window.setInterval(async () => {
      const response = await fetch("/api/applications", { cache: "no-store" });
      if (!response.ok) return;
      const latest = await response.json() as Application[];
      setApplications(latest);
    }, 5000);

    return () => window.clearInterval(interval);
  }, []);

  const metrics = useMemo<TrackerMetrics>(() => {
    const byStatus: TrackerMetrics["byStatus"] = {
      shortlisted: 0,
      tailored: 0,
      ready_to_apply: 0,
      applied: 0,
    };
    for (const application of applications) byStatus[application.status] += 1;
    return {
      ...initialMetrics,
      byStatus,
    };
  }, [applications, initialMetrics]);

  function getAppsByStage(stage: ApplicationStage): Application[] {
    return applications.filter((a) => a.status === stage);
  }

  async function refreshApplications() {
    const response = await fetch("/api/applications", { cache: "no-store" });
    if (!response.ok) return;
    const latest = await response.json() as Application[];
    setApplications(latest);
  }

  async function loadDetail(id: string) {
    const response = await fetch(`/api/applications/${id}`, { cache: "no-store" });
    if (!response.ok) return;
    const detail = await response.json() as ApplicationDetail;
    setDetails((prev) => ({ ...prev, [id]: detail }));
  }

  function handleDragStart(event: DragStartEvent) {
    const app = applications.find((a) => a.id === event.active.id);
    setActiveApp(app ?? null);
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;
    const activeApplication = applications.find((a) => a.id === activeId);
    if (!activeApplication) return;

    const overIsColumn = STAGES.includes(overId as ApplicationStage);
    const overApplication = applications.find((a) => a.id === overId);
    const targetStage: ApplicationStage | null = overIsColumn
      ? (overId as ApplicationStage)
      : overApplication?.status ?? null;

    if (!targetStage || targetStage === "applied" || activeApplication.status === targetStage) return;

    setApplications((prev) =>
      prev.map((application) =>
        application.id === activeId
          ? {
              ...application,
              status: targetStage,
              statusHistory: [
                ...application.statusHistory,
                { status: targetStage, timestamp: new Date().toISOString() },
              ],
            }
          : application
      )
    );
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active } = event;
    setActiveApp(null);
    const activeId = active.id as string;
    const activeApplication = applications.find((a) => a.id === activeId);
    if (!activeApplication || activeApplication.status === "applied") return;

    fetch(`/api/applications/${activeId}/stage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: activeApplication.status }),
    }).catch(console.error);
  }

  function handleMove(id: string, direction: "left" | "right") {
    const application = applications.find((a) => a.id === id);
    if (!application) return;

    const currentIndex = STAGES.indexOf(application.status);
    const newIndex = direction === "left" ? currentIndex - 1 : currentIndex + 1;
    if (newIndex < 0 || newIndex >= STAGES.length) return;

    const newStage = STAGES[newIndex];
    if (newStage === "applied") return;

    const now = new Date().toISOString();
    setApplications((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: newStage,
              statusHistory: [...item.statusHistory, { status: newStage, timestamp: now }],
            }
          : item
      )
    );

    fetch(`/api/applications/${id}/stage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: newStage }),
    }).catch(console.error);
  }

  async function handleApprove(id: string) {
    setBusyId(id);
    try {
      await fetch(`/api/applications/${id}/review`, { method: "POST" });
      await refreshApplications();
      await loadDetail(id);
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRequestChanges(id: string) {
    setBusyId(id);
    try {
      await fetch(`/api/applications/${id}/revise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeFeedback: resumeFeedback[id] ?? "",
          coverLetterFeedback: coverLetterFeedback[id] ?? "",
        }),
      });
      setResumeFeedback((prev) => ({ ...prev, [id]: "" }));
      setCoverLetterFeedback((prev) => ({ ...prev, [id]: "" }));
      setEditingId(null);
      await refreshApplications();
      await loadDetail(id);
    } finally {
      setBusyId(null);
    }
  }

  async function handleExpand(id: string) {
    const next = expandedId === id ? null : id;
    setExpandedId(next);
    if (next && !details[id]) {
      await loadDetail(id);
    }
  }

  const totalActive = applications.length;

  return (
    <div className="flex flex-col min-h-full">
      <div className="px-6 py-5 border-b border-outline-variant/10 flex items-center justify-between flex-shrink-0 bg-surface-container-lowest">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold text-on-surface">Tracker</h1>
            <span className="px-2.5 py-1 bg-primary text-on-primary text-[11px] font-black uppercase tracking-widest rounded-full">
              {totalActive} Active
            </span>
          </div>
          <p className="text-on-surface-variant mt-1 text-sm">
            Shortlisted jobs move here automatically. Tailoring updates the kanban as review packages become ready.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refreshApplications} className="flex items-center gap-2 px-3 py-2 bg-surface-container rounded-xl text-sm font-medium text-on-surface-variant hover:text-on-surface transition-colors">
            <Icon name="refresh" size={16} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto p-6 no-scrollbar">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4 min-w-max">
            {STAGES.map((stage) => (
              <KanbanColumn
                key={stage}
                stage={stage}
                applications={getAppsByStage(stage)}
                onMove={handleMove}
              />
            ))}
          </div>

          <DragOverlay>
            {activeApp ? <KanbanCard application={activeApp} /> : null}
          </DragOverlay>
        </DndContext>

        <section className="mt-8 bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm">
          <div className="px-5 py-4 border-b border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary">Workflow Review</p>
            <p className="text-sm text-on-surface-variant mt-1">Expand a job to review the tailored resume and cover letter, approve it, or send revision notes back to the tailoring worker.</p>
          </div>

          <div className="divide-y divide-outline-variant/10">
            {applications.map((application) => {
              const detail = details[application.id];
              const pkg = detail?.package ?? application.package;
              const resumePdf = pkg?.artifacts.find((artifact) => artifact.type === "resume_pdf");
              const coverLetterPdf = pkg?.artifacts.find((artifact) => artifact.type === "cover_letter_pdf");
              const resumeDraft = pkg?.resumeSource;
              const coverDraft = pkg?.coverLetterSource;

              return (
                <div key={application.id} className="px-5 py-4">
                  <button
                    onClick={() => void handleExpand(application.id)}
                    className="w-full flex items-center gap-4 text-left"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-black text-on-surface">{application.title}</h2>
                        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-surface-container text-on-surface">
                          {applicationStageLabel(application.status)}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                          {application.tailoringStatus.replaceAll("_", " ")}
                        </span>
                      </div>
                      <p className="text-sm text-on-surface-variant mt-1">{application.company} - {application.location}</p>
                    </div>
                    <div className="text-right text-xs text-on-surface-variant">
                      <div>{application.resumeName ?? "Default resume"}</div>
                      <div>{formatDate(application.updatedAt)}</div>
                    </div>
                    <Icon name={expandedId === application.id ? "expand_less" : "expand_more"} size={18} className="text-on-surface-variant" />
                  </button>

                  {expandedId === application.id ? (
                    <div className="mt-4 grid grid-cols-12 gap-4">
                      <div className="col-span-12 lg:col-span-5 space-y-3">
                        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4">
                          <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Job Summary</p>
                          <p className="text-sm text-on-surface-variant leading-relaxed">{detail?.job?.summary ?? detail?.job?.retrievalReason ?? "Tailoring package in progress."}</p>
                          {detail?.job?.strengths.length ? (
                            <p className="text-xs text-on-surface-variant mt-3">Strengths: {detail.job.strengths.join("; ")}</p>
                          ) : null}
                        </div>

                        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4">
                          <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Package Actions</p>
                          <div className="flex flex-wrap gap-2">
                            {resumePdf ? (
                              <a href={`/api/applications/${application.id}/artifacts/${resumePdf.id}`} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-surface-container text-sm font-bold text-on-surface hover:bg-surface-container-high">
                                Resume PDF
                              </a>
                            ) : null}
                            {coverLetterPdf ? (
                              <a href={`/api/applications/${application.id}/artifacts/${coverLetterPdf.id}`} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-surface-container text-sm font-bold text-on-surface hover:bg-surface-container-high">
                                Cover Letter PDF
                              </a>
                            ) : null}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {application.status === "tailored" ? (
                              <>
                                <button disabled={busyId === application.id} onClick={() => void handleApprove(application.id)} className="px-3 py-2 rounded-lg cta-gradient text-white text-sm font-bold disabled:opacity-60">
                                  Approve
                                </button>
                                <button onClick={() => setEditingId(editingId === application.id ? null : application.id)} className="px-3 py-2 rounded-lg bg-surface-container text-sm font-bold text-on-surface hover:bg-surface-container-high">
                                  Edit
                                </button>
                              </>
                            ) : null}
                            {application.status === "shortlisted" && application.tailoringStatus === "failed" ? (
                              <button disabled={busyId === application.id} onClick={() => void handleRequestChanges(application.id)} className="px-3 py-2 rounded-lg bg-primary text-white text-sm font-bold disabled:opacity-60">
                                Regenerate now
                              </button>
                            ) : null}
                            {application.status === "ready_to_apply" ? (
                              <button disabled className="px-3 py-2 rounded-lg bg-surface-container text-sm font-bold text-on-surface-variant">
                                Apply agent coming next phase
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="col-span-12 lg:col-span-7 space-y-3">
                        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4">
                          <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Resume Draft</p>
                          {resumeDraft ? (
                            <>
                              <p className="text-sm font-bold text-on-surface">{resumeDraft.headline}</p>
                              <p className="text-sm text-on-surface-variant mt-2">{resumeDraft.summary}</p>
                              <ul className="mt-3 space-y-2">
                                {resumeDraft.bullets.map((bullet, index) => (
                                  <li key={index} className="text-sm text-on-surface-variant">
                                    <span className="font-semibold text-on-surface">{bullet.source}</span>
                                    <div className="mt-1">{bullet.rewrite}</div>
                                  </li>
                                ))}
                              </ul>
                            </>
                          ) : (
                            <p className="text-sm text-on-surface-variant">Tailoring in progress.</p>
                          )}
                        </div>

                        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4">
                          <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Cover Letter Draft</p>
                          {coverDraft ? (
                            <div className="space-y-2 text-sm text-on-surface-variant">
                              <p>{coverDraft.greeting}</p>
                              <p>{coverDraft.opening}</p>
                              {coverDraft.body.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                              <p>{coverDraft.closing}</p>
                            </div>
                          ) : (
                            <p className="text-sm text-on-surface-variant">Cover letter is being generated.</p>
                          )}
                        </div>

                        {editingId === application.id ? (
                          <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 space-y-3">
                            <p className="text-[10px] font-black uppercase tracking-widest text-primary">Revision Notes</p>
                            <div>
                              <label className="text-xs font-bold text-on-surface">Resume feedback</label>
                              <textarea value={resumeFeedback[application.id] ?? ""} onChange={(event) => setResumeFeedback((prev) => ({ ...prev, [application.id]: event.target.value }))} className="mt-1 min-h-24 w-full rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface" placeholder="Tell the tailoring agent what to change in the resume." />
                            </div>
                            <div>
                              <label className="text-xs font-bold text-on-surface">Cover letter feedback</label>
                              <textarea value={coverLetterFeedback[application.id] ?? ""} onChange={(event) => setCoverLetterFeedback((prev) => ({ ...prev, [application.id]: event.target.value }))} className="mt-1 min-h-24 w-full rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface" placeholder="Tell the tailoring agent what to change in the cover letter." />
                            </div>
                            <div className="flex gap-2">
                              <button disabled={busyId === application.id} onClick={() => void handleRequestChanges(application.id)} className="px-3 py-2 rounded-lg bg-primary text-white text-sm font-bold disabled:opacity-60">
                                Send back to tailoring
                              </button>
                              <button onClick={() => setEditingId(null)} className="px-3 py-2 rounded-lg bg-surface-container text-sm font-bold text-on-surface">
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="flex-shrink-0 border-t border-outline-variant/10 bg-surface-container-lowest px-6 py-4">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <Icon name="playlist_add_check" size={16} className="text-primary" />
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">Shortlisted</p>
              <p className="text-sm font-black text-on-surface">{metrics.byStatus.shortlisted}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Icon name="description" size={16} className="text-secondary" />
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">Tailored</p>
              <p className="text-sm font-black text-on-surface">{metrics.byStatus.tailored}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Icon name="verified" size={16} className="text-on-tertiary-container" />
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-on-surface-variant">Ready to Apply</p>
              <p className="text-sm font-black text-on-surface">{metrics.byStatus.ready_to_apply}</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

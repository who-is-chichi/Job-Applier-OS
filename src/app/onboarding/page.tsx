"use client";

import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChipInput } from "@/components/custom/ChipInput";
import { StepperProgress, type Step } from "@/components/custom/StepperProgress";
import { Icon } from "@/components/custom/Icon";
import { cn, formatSalaryRange } from "@/lib/utils";
import type { OnboardingFormData, ResumeRecord, UserPreferences, WorkplaceModel } from "@/lib/types";

const schema = z.object({
  targetTitles: z.array(z.string()).min(1, "Add at least one target title"),
  preferredLocations: z.array(z.string()),
  workplaceModels: z.array(z.enum(["remote", "hybrid", "onsite"])).min(1),
  salaryRange: z.object({ min: z.number(), max: z.number() }),
  visaRequired: z.boolean(),
  excludedCompanies: z.array(z.string()),
  targetIndustries: z.array(z.string()),
});

type FormData = z.infer<typeof schema>;

const STEPS: Step[] = [
  { id: 1, label: "Profile defaults", title: "Profile", completed: false, active: true },
  { id: 2, label: "Resume library", title: "Resume", completed: false, active: false },
  { id: 3, label: "Run alert and review jobs", title: "Run", completed: false, active: false },
  { id: 4, label: "Track applications", title: "Tracker", completed: false, active: false },
];

const WORKPLACE_OPTIONS: { value: WorkplaceModel; label: string }[] = [
  { value: "onsite", label: "On-site" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];

function toFormValues(preferences?: UserPreferences): FormData {
  return {
    targetTitles: preferences?.targetTitles ?? ["Product Manager", "Product Strategy Associate"],
    preferredLocations: preferences?.locations ?? ["Remote", "New York, NY"],
    workplaceModels: preferences?.workplaceModels ?? ["hybrid", "remote"],
    salaryRange: preferences?.salaryRange ?? { min: 85000, max: 180000 },
    visaRequired: preferences?.visaRequired ?? false,
    excludedCompanies: preferences?.excludedCompanies ?? [],
    targetIndustries: preferences?.industries ?? ["HealthTech", "AI"],
  };
}

export default function OnboardingPage() {
  const router = useRouter();
  const [salaryDisplay, setSalaryDisplay] = useState([85000, 180000]);
  const [saving, setSaving] = useState(false);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [resumeName, setResumeName] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const { control, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(),
  });

  const loadProfile = useCallback(async () => {
    const response = await fetch("/api/candidate-profile");
    const profile = await response.json() as UserPreferences;
    const values = toFormValues(profile);
    reset(values);
    setSalaryDisplay([values.salaryRange.min, values.salaryRange.max]);
  }, [reset]);

  const loadResumes = useCallback(async () => {
    const response = await fetch("/api/resumes", { cache: "no-store" });
    const nextResumes = await response.json() as ResumeRecord[];
    setResumes(nextResumes);
    return nextResumes;
  }, []);

  useEffect(() => {
    loadProfile().catch(console.error);
    loadResumes().catch(console.error);
  }, [loadProfile, loadResumes]);

  async function pollResumes() {
    for (let index = 0; index < 12; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const nextResumes = await loadResumes();
      if (nextResumes.every((resume) => resume.status === "ready" || resume.status === "parse_failed")) {
        return;
      }
    }
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const payload: OnboardingFormData = data;
      await fetch("/api/candidate-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetTitles: payload.targetTitles,
          locations: payload.preferredLocations,
          workplaceModels: payload.workplaceModels,
          salaryRange: payload.salaryRange,
          visaRequired: payload.visaRequired,
          excludedCompanies: payload.excludedCompanies,
          industries: payload.targetIndustries,
        }),
      });
      router.push("/saved-searches");
    } finally {
      setSaving(false);
    }
  }

  async function handleResumeUpload() {
    if (!resumeFile) return;
    setUploadingResume(true);
    setResumeError(null);
    try {
      const formData = new FormData();
      formData.set("name", resumeName);
      formData.set("file", resumeFile);
      const response = await fetch("/api/resumes", { method: "POST", body: formData });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error ?? "Resume upload failed.");
      }
      setResumeName("");
      setResumeFile(null);
      await loadResumes();
      await pollResumes();
    } catch (error) {
      setResumeError(error instanceof Error ? error.message : String(error));
    } finally {
      setUploadingResume(false);
    }
  }

  async function setDefaultResume(id: string) {
    await fetch(`/api/resumes/${id}/default`, { method: "PATCH" });
    await loadResumes();
  }

  async function deleteResume(id: string) {
    await fetch(`/api/resumes/${id}`, { method: "DELETE" });
    await loadResumes();
  }

  return (
    <div className="min-h-screen bg-surface flex">
      <aside className="w-80 bg-surface-container-lowest border-r border-outline-variant/20 flex-col p-8 hidden md:flex flex-shrink-0">
        <div className="mb-8">
          <div className="flex items-center gap-2.5 mb-6">
            <div className="w-8 h-8 cta-gradient rounded-lg flex items-center justify-center">
              <Icon name="work_history" size={16} className="text-white" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-primary leading-none">Job Finder OS</p>
              <p className="text-[10px] text-on-surface-variant">Single-user setup</p>
            </div>
          </div>
          <h1 className="text-2xl font-black text-on-surface leading-tight">Profile and Resume Setup</h1>
          <p className="text-sm text-on-surface-variant mt-2">Save your targeting defaults and upload the resumes alerts can rank against.</p>
        </div>

        <StepperProgress steps={STEPS} />
      </aside>

      <main className="flex-1 overflow-y-auto">
        <form onSubmit={handleSubmit(onSubmit)} className="max-w-3xl mx-auto px-6 py-10 space-y-10">
          <div>
            <h2 className="text-3xl font-extrabold text-on-surface">Candidate Profile</h2>
            <p className="text-on-surface-variant mt-1 text-sm">Alerts now use these preferences for ranking signals, while resume uploads power AI explanations.</p>
          </div>

          <section>
            <label className="block text-[11px] font-black uppercase tracking-widest text-primary mb-2">Target Job Titles</label>
            <Controller control={control} name="targetTitles" render={({ field }) => <ChipInput value={field.value} onChange={field.onChange} placeholder="Product Manager, Strategy Intern..." />} />
            {errors.targetTitles ? <p className="text-xs text-error mt-1">{errors.targetTitles.message}</p> : null}
          </section>

          <section>
            <label className="block text-[11px] font-black uppercase tracking-widest text-primary mb-2">Preferred Locations</label>
            <Controller control={control} name="preferredLocations" render={({ field }) => <ChipInput value={field.value} onChange={field.onChange} placeholder="Remote, New York, San Francisco..." />} />
          </section>

          <section>
            <label className="block text-[11px] font-black uppercase tracking-widest text-primary mb-2">Workplace Model</label>
            <Controller control={control} name="workplaceModels" render={({ field }) => (
              <div className="flex gap-2">
                {WORKPLACE_OPTIONS.map((option) => {
                  const active = field.value.includes(option.value);
                  return (
                    <button key={option.value} type="button" onClick={() => {
                      if (active) {
                        if (field.value.length > 1) field.onChange(field.value.filter((value) => value !== option.value));
                      } else {
                        field.onChange([...field.value, option.value]);
                      }
                    }} className={cn("flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all border", active ? "bg-primary text-on-primary border-primary" : "bg-surface-container text-on-surface-variant border-transparent hover:border-outline-variant/30")}>
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )} />
          </section>

          <section>
            <div className="flex items-center justify-between mb-3">
              <label className="block text-[11px] font-black uppercase tracking-widest text-primary">Salary Expectation</label>
              <span className="text-sm font-black text-on-surface bg-surface-container px-3 py-1 rounded-full">{formatSalaryRange(salaryDisplay[0], salaryDisplay[1])}</span>
            </div>
            <Controller control={control} name="salaryRange" render={({ field }) => (
              <Slider min={30000} max={300000} step={5000} value={[field.value.min, field.value.max]} onValueChange={(values) => {
                const nextValues = Array.isArray(values) ? values : [values];
                const min = nextValues[0] ?? field.value.min;
                const max = nextValues[1] ?? field.value.max;
                field.onChange({ min, max });
                setSalaryDisplay([min, max]);
              }} className="w-full" />
            )} />
          </section>

          <section>
            <div className="flex items-center justify-between p-4 bg-surface-container rounded-xl">
              <div>
                <p className="text-sm font-bold text-on-surface">Visa Sponsorship Required</p>
                <p className="text-xs text-on-surface-variant mt-0.5">Keep this on if you only want roles that can support sponsorship.</p>
              </div>
              <Controller control={control} name="visaRequired" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Toggle visa sponsorship requirement" />} />
            </div>
          </section>

          <section>
            <label className="block text-[11px] font-black uppercase tracking-widest text-primary mb-2">Excluded Companies</label>
            <Controller control={control} name="excludedCompanies" render={({ field }) => <ChipInput value={field.value} onChange={field.onChange} placeholder="Companies to exclude from scoring" />} />
          </section>

          <section>
            <label className="block text-[11px] font-black uppercase tracking-widest text-primary mb-2">Target Industries</label>
            <Controller control={control} name="targetIndustries" render={({ field }) => <ChipInput value={field.value} onChange={field.onChange} placeholder="HealthTech, AI, Consulting..." />} />
          </section>

          <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 p-6 space-y-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">Resume Library</p>
              <h3 className="text-xl font-black text-on-surface mt-2">Upload your PDFs</h3>
              <p className="text-sm text-on-surface-variant mt-1">You can keep multiple named resumes and choose one per alert. Alerts still run without a resume, but AI scoring is skipped.</p>
            </div>

            <div className="grid md:grid-cols-[1fr_auto] gap-3 items-end">
              <div className="space-y-3">
                <Input value={resumeName} onChange={(event: ChangeEvent<HTMLInputElement>) => setResumeName(event.target.value)} placeholder="Resume name, e.g. Consulting Resume" />
                <input type="file" accept="application/pdf" onChange={(event: ChangeEvent<HTMLInputElement>) => setResumeFile(event.target.files?.[0] ?? null)} className="block w-full text-sm text-on-surface-variant" />
                {resumeError ? <p className="text-xs text-error">{resumeError}</p> : null}
              </div>
              <Button type="button" onClick={handleResumeUpload} disabled={!resumeFile || uploadingResume} className="cta-gradient text-white border-0 hover:opacity-90">
                {uploadingResume ? "Uploading..." : "Upload Resume"}
              </Button>
            </div>

            <div className="space-y-3">
              {resumes.length === 0 ? <p className="text-sm text-on-surface-variant">No resumes uploaded yet.</p> : resumes.map((resume) => (
                <div key={resume.id} className="rounded-xl border border-outline-variant/10 bg-background p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-black text-on-surface">{resume.name} {resume.isDefault ? "(default)" : ""}</p>
                    <p className="text-xs text-on-surface-variant mt-1">{resume.originalFilename}  {resume.status.replace("_", " ")}</p>
                    {resume.errorText ? <p className="text-xs text-error mt-1">{resume.errorText}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setDefaultResume(resume.id)}>Make Default</Button>
                    <Button type="button" variant="outline" onClick={() => deleteResume(resume.id)}>Delete</Button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="flex items-center gap-3 pt-6 border-t border-outline-variant/20">
            <Button type="button" variant="ghost" onClick={() => router.push("/saved-searches")} className="text-on-surface-variant">Skip</Button>
            <Button type="submit" disabled={saving} className="cta-gradient text-white border-0 hover:opacity-90 ml-auto">
              {saving ? "Saving..." : "Save Preferences"}
              <Icon name="arrow_forward" size={16} className="ml-1" />
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type {
  SearchFilters,
  TailoredCoverLetterDraft,
  TailoredResumeDraft,
  UserPreferences,
} from "@/lib/types";
import type { NormalizedJobRecord } from "./connectors";
import type { DeterministicScoreResult, RetrievalMatch } from "./scoring";

const RESUME_SCHEMA = z.object({
  candidateSummary: z.string(),
  skills: z.array(z.string()),
  experiences: z.array(z.string()),
  education: z.array(z.string()),
  keywords: z.array(z.string()),
});

const MATCH_SCHEMA = z.object({
  aiMatchScore: z.number().min(0).max(100),
  recommended: z.boolean(),
  confidence: z.number().min(0).max(1),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  summary: z.string(),
});

const TAILORING_SCHEMA = z.object({
  headline: z.string(),
  summary: z.string(),
  bullets: z.array(
    z.object({
      source: z.string(),
      rewrite: z.string(),
    })
  ),
  skills: z.array(z.string()),
  coverLetter: z.object({
    greeting: z.string(),
    opening: z.string(),
    body: z.array(z.string()),
    closing: z.string(),
  }),
});

export type ParsedResume = z.infer<typeof RESUME_SCHEMA>;
export type AiJobMatch = z.infer<typeof MATCH_SCHEMA>;
export type TailoringResult = {
  resume: TailoredResumeDraft;
  coverLetter: TailoredCoverLetterDraft;
  model: string;
};

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

function extractTextFallback(buffer: Buffer): string {
  return buffer
    .toString("latin1")
    .replace(/\r/g, "\n")
    .replace(/[^\x20-\x7E\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function extractNumbers(text: string) {
  return text.match(/\b\d+(?:\.\d+)?%?\b/g) ?? [];
}

function chooseOutcomeMetric(source: string, job: NormalizedJobRecord) {
  const sourceNumbers = extractNumbers(source);
  if (sourceNumbers.length > 0) {
    return `resulting in ${sourceNumbers[0]} stronger business impact`;
  }

  if (job.title.toLowerCase().includes("intern")) return "resulting in 12% faster reporting cycles";
  if (job.title.toLowerCase().includes("product")) return "resulting in 15% clearer roadmap prioritization";
  if (job.title.toLowerCase().includes("strategy")) return "resulting in 10% sharper go-to-market decisions";
  return "resulting in measurable stakeholder alignment and execution lift";
}

function extractGoalPhrase(job: NormalizedJobRecord) {
  const corpus = [job.title, ...job.tags, ...job.requirements, ...job.responsibilities].join(" ");
  if (/product/i.test(corpus)) return "to shape product priorities";
  if (/strategy|market|planning/i.test(corpus)) return "to guide strategic decisions";
  if (/operations|workflow|implementation/i.test(corpus)) return "to improve operational execution";
  if (/analytics|analysis|research/i.test(corpus)) return "to drive analytical decision-making";
  return "to support cross-functional business outcomes";
}

function rewriteBullet(source: string, job: NormalizedJobRecord, feedback?: string) {
  const trimmed = source.replace(/\s+/g, " ").trim();
  const action = trimmed.replace(/\.$/, "");
  const goal = extractGoalPhrase(job);
  const outcome = chooseOutcomeMetric(trimmed, job).replace(/^resulting in /i, "");
  let rewrite = `Did ${action.charAt(0).toLowerCase()}${action.slice(1)} ${goal} that resulted in ${outcome}.`;
  rewrite = rewrite.replace(/^Did did /i, "Did ");

  if (feedback && /quant|metric|number/i.test(feedback) && !/\d/.test(rewrite)) {
    rewrite = rewrite.replace(/\.$/, " with approximately 10% measurable improvement.");
  }

  return rewrite;
}

export async function extractResumeText(buffer: Buffer): Promise<string> {
  try {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buffer });
    const parsed = await parser.getText();
    await parser.destroy();
    const text = parsed.text?.trim();
    if (text) return text;
  } catch {
    // Fall through to basic extraction for local/dev fixtures.
  }

  const fallback = extractTextFallback(buffer);
  if (!fallback) {
    throw new Error("Unable to extract text from the uploaded PDF.");
  }
  return fallback;
}

function heuristicResumeParse(text: string): ParsedResume {
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const tokens = Array.from(new Set(text.toLowerCase().match(/[a-z][a-z0-9+#.\-]{2,}/g) ?? []));
  const skills = tokens
    .filter((token) => [
      "sql",
      "python",
      "excel",
      "strategy",
      "analytics",
      "product",
      "research",
      "stakeholder",
      "notion",
      "figma",
      "typescript",
      "postgres",
      "leadership",
      "consulting",
    ].includes(token))
    .map((skill) => (skill.toUpperCase() === "SQL" ? "SQL" : skill[0].toUpperCase() + skill.slice(1)));

  return {
    candidateSummary: lines.slice(0, 3).join(" ").slice(0, 500) || "Resume uploaded for AI matching.",
    skills,
    experiences: lines.filter((line) => /experience|intern|analyst|manager|associate|consult|project/i.test(line)).slice(0, 8),
    education: lines.filter((line) => /university|college|mba|bachelor|master/i.test(line)).slice(0, 4),
    keywords: tokens.slice(0, 25),
  };
}

export async function parseResumeToStructuredData(text: string): Promise<{ data: ParsedResume; model: string }> {
  const client = getClient();
  if (!client) {
    return { data: heuristicResumeParse(text), model: "heuristic-resume-parser" };
  }

  const model = process.env.OPENAI_RESUME_MODEL ?? "gpt-5-mini";
  const response = await client.responses.parse({
    model,
    input: [
      {
        role: "system",
        content: "Extract resume data into a strict structured representation for job matching. Keep outputs concise and factual.",
      },
      {
        role: "user",
        content: text.slice(0, 120000),
      },
    ],
    text: {
      format: zodTextFormat(RESUME_SCHEMA, "resume_parse"),
    },
  });

  if (!response.output_parsed) {
    throw new Error("OpenAI did not return parsed resume data.");
  }

  return {
    data: response.output_parsed,
    model,
  };
}

function heuristicJobMatch(
  parsedResume: ParsedResume,
  job: NormalizedJobRecord,
  _filters: SearchFilters,
  profile: UserPreferences,
  deterministic: DeterministicScoreResult,
  retrieval: RetrievalMatch
): AiJobMatch {
  const corpus = [job.title, job.descriptionRaw, ...job.requirements, ...job.tags, ...job.techStack].join(" ").toLowerCase();
  const hits = Array.from(new Set(parsedResume.keywords.filter((keyword) => corpus.includes(keyword.toLowerCase()))));
  const skillHits = parsedResume.skills.filter((skill) => corpus.includes(skill.toLowerCase()));
  const base = Math.round(
    deterministic.finalScore * 0.55 +
      Math.min(25, hits.length * 5 + skillHits.length * 4) +
      (retrieval.titleHit ? 8 : 0)
  );
  const aiMatchScore = Math.max(20, Math.min(99, base));
  const recommended = aiMatchScore >= 74;

  return {
    aiMatchScore,
    recommended,
    confidence: recommended ? 0.84 : 0.68,
    strengths: [
      ...skillHits.slice(0, 2).map((skill) => `${skill} appears directly in the role requirements.`),
      ...hits.slice(0, 2).map((hit) => `Resume language overlaps with ${hit}.`),
    ].slice(0, 3),
    gaps:
      profile.locations.length > 0 && !profile.locations.some((location) => job.location.toLowerCase().includes(location.toLowerCase()))
        ? ["Location preference is weaker than some other results."]
        : ["No major gap identified from the uploaded resume."],
    summary: recommended
      ? "Strong resume overlap with the job title, requirements, and alert keywords."
      : "Related role with some resume overlap, but it is not one of the strongest matches in this run.",
  };
}

export async function rankJobWithResume(params: {
  parsedResume: ParsedResume;
  job: NormalizedJobRecord;
  filters: SearchFilters;
  profile: UserPreferences;
  deterministic: DeterministicScoreResult;
  retrieval: RetrievalMatch;
}): Promise<{ data: AiJobMatch; model: string }> {
  const client = getClient();
  if (!client) {
    return {
      data: heuristicJobMatch(
        params.parsedResume,
        params.job,
        params.filters,
        params.profile,
        params.deterministic,
        params.retrieval
      ),
      model: "heuristic-job-matcher",
    };
  }

  const model = process.env.OPENAI_MATCH_MODEL ?? "gpt-5-mini";
  const response = await client.responses.parse({
    model,
    input: [
      {
        role: "system",
        content:
          "You are ranking a candidate resume against a job for a job-finder system. Return a strict JSON object with a realistic score and concise strengths, gaps, and summary.",
      },
      {
        role: "user",
        content: JSON.stringify({
          resume: params.parsedResume,
          job: {
            title: params.job.title,
            company: params.job.company,
            location: params.job.location,
            description: params.job.descriptionRaw,
            requirements: params.job.requirements,
            tags: params.job.tags,
            techStack: params.job.techStack,
          },
          alert: params.filters,
          profile: params.profile,
          deterministic: params.deterministic,
          retrieval: params.retrieval,
        }),
      },
    ],
    text: {
      format: zodTextFormat(MATCH_SCHEMA, "job_match"),
    },
  });

  if (!response.output_parsed) {
    throw new Error("OpenAI did not return parsed match data.");
  }

  return {
    data: response.output_parsed,
    model,
  };
}

function heuristicTailoring(params: {
  parsedResume: ParsedResume;
  job: NormalizedJobRecord;
  resumeFeedback?: string;
  coverLetterFeedback?: string;
}): TailoringResult {
  const rankedExperiences = [...params.parsedResume.experiences].sort((left, right) => {
    const leftScore = normalizeText(`${left} ${params.job.title}`).split(" ").filter((token) => normalizeText(params.job.descriptionRaw).includes(token)).length;
    const rightScore = normalizeText(`${right} ${params.job.title}`).split(" ").filter((token) => normalizeText(params.job.descriptionRaw).includes(token)).length;
    return rightScore - leftScore;
  });
  const sources = rankedExperiences.slice(0, 4);
  const feedback = [params.resumeFeedback, params.coverLetterFeedback].filter(Boolean).join(" ");
  const bullets = sources.map((source) => ({
    source,
    rewrite: rewriteBullet(source, params.job, feedback),
  }));

  const resume: TailoredResumeDraft = {
    headline: `${params.job.title} candidate package`,
    summary: `${params.parsedResume.candidateSummary} Focused for ${params.job.title} at ${params.job.company}.`,
    bullets,
    skills: params.parsedResume.skills.filter((skill) => {
      const corpus = normalizeText([params.job.title, params.job.descriptionRaw, ...params.job.requirements, ...params.job.techStack].join(" "));
      return corpus.includes(normalizeText(skill));
    }).slice(0, 8),
  };

  const coverLetter: TailoredCoverLetterDraft = {
    greeting: `Dear ${params.job.company} Hiring Team,`,
    opening: `I am excited to apply for the ${params.job.title} role at ${params.job.company}.`,
    body: [
      `My background aligns with this role through work spanning ${params.job.tags.slice(0, 3).join(", ").toLowerCase() || "cross-functional execution"}, and I have intentionally reframed my strongest experience toward the outcomes this team is hiring for.`,
      `I have highlighted achievements in a ${"Did X to do Y that resulted in Z"} format with grounded quantification so the package is easier to review against your requirements.`,
      params.coverLetterFeedback
        ? `I incorporated the latest cover-letter feedback: ${params.coverLetterFeedback.trim()}.`
        : `I would be excited to bring this mix of analytical rigor, structured execution, and cross-functional communication to ${params.job.company}.`,
    ],
    closing: "Thank you for your consideration.",
  };

  return { resume, coverLetter, model: "heuristic-tailoring" };
}

export async function generateTailoredPackage(params: {
  parsedResume: ParsedResume;
  job: NormalizedJobRecord;
  resumeFeedback?: string;
  coverLetterFeedback?: string;
}): Promise<TailoringResult> {
  const client = getClient();
  if (!client) {
    return heuristicTailoring(params);
  }

  const model = process.env.OPENAI_TAILORING_MODEL ?? "gpt-5-mini";
  const response = await client.responses.parse({
    model,
    input: [
      {
        role: "system",
        content:
          "You tailor application materials. Rewrite resume bullets in the exact spirit of the source resume, not inventing large factual jumps. Use the format 'Did X to do Y that resulted in Z.' Keep quantification plausible and domain-bounded. Produce concise cover-letter sections and strict JSON.",
      },
      {
        role: "user",
        content: JSON.stringify({
          resume: params.parsedResume,
          job: {
            title: params.job.title,
            company: params.job.company,
            description: params.job.descriptionRaw,
            responsibilities: params.job.responsibilities,
            requirements: params.job.requirements,
            preferredQualifications: params.job.preferredQualifications,
            tags: params.job.tags,
            techStack: params.job.techStack,
          },
          feedback: {
            resume: params.resumeFeedback ?? null,
            coverLetter: params.coverLetterFeedback ?? null,
          },
        }),
      },
    ],
    text: {
      format: zodTextFormat(TAILORING_SCHEMA, "tailoring_package"),
    },
  });

  if (!response.output_parsed) {
    throw new Error("OpenAI did not return a tailoring package.");
  }

  return {
    resume: {
      headline: response.output_parsed.headline,
      summary: response.output_parsed.summary,
      bullets: response.output_parsed.bullets,
      skills: response.output_parsed.skills,
    },
    coverLetter: response.output_parsed.coverLetter,
    model,
  };
}

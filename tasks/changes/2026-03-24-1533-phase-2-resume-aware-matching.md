# 2026-03-24 15:33 - Phase 2 Resume-Aware Matching

## Intent
Implement the Phase 2 resume-aware matching plan: allow multiple PDF resumes, parse them into structured candidate data, retrieve all related jobs for wildcard alerts, rank those jobs with AI, and surface the new behavior through the app UI and worker-backed execution model.

## Implementation Summary
- extended the Prisma schema with `Resume`, `ResumeParseRun`, `AlertJob`, and `WorkerJob`, and repurposed `JobMatch` as the AI-ranking layer tied to an alert job
- added local-disk and S3-compatible storage providers plus queue-backed resume parsing and AI ranking services
- changed alert retrieval from hard match persistence to wildcard keyword retrieval over title and description, persisting all related jobs per alert
- added resume library APIs and UI, per-alert resume selection, updated saved alert/job feed/job detail views, and worker drain behavior for local development
- updated the QA suite with heuristic AI unit tests and a localhost Playwright flow for upload -> alert create -> run -> feed -> detail

## Touched Systems
- Prisma schema and generated client
- job-finder services, scoring, AI helpers, storage, worker execution, and scripts
- saved searches, onboarding, jobs feed/detail, and resume APIs
- Vitest and Playwright test suites plus resume fixture assets
- governance records in `tasks/`

## Migration Notes
- `SearchFilters.jobTitles` is now coerced into `keywords` for backward compatibility
- `JobMatch.alertJobId` remains nullable for existing Phase 1 rows; new Phase 2 rows populate it
- pushing the schema required Prisma's acknowledgement flag because of the new nullable unique constraint on `alertJobId`

## Tests Run
- `npm run typecheck`
- `node_modules\.bin\vitest.cmd run`
- `npm run build`
- `node_modules\.bin\playwright.cmd test`
- `node_modules\.bin\tsx.cmd scripts/run-alerts-once.ts`
- `npx prisma db push --accept-data-loss`
- `npm run db:seed`

## Reviewer Notes
- keep job-match migration backward-compatible instead of resetting the local DB
- lazy-load the PDF parser to avoid server-start crashes on pages that import the service layer
- drain local worker jobs in a loop so queued follow-up jobs complete during localhost usage

## QA Findings
- initial localhost QA exposed a runtime crash from eager `pdf-parse` loading; fixed with lazy import
- initial localhost QA exposed incomplete worker autorun behavior; fixed by draining queued jobs in repeated passes
- final localhost QA passed the resume upload, alert creation, immediate run, job feed, and job detail flow

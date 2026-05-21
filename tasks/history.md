# Project History

## 2026-03-24 - Phase 1 Job Finder System kickoff
- Scope: begin migration from mock data to a Postgres-backed alert, ingestion, matching, and tracker workflow.
- Why: the current app only simulates alert creation and job discovery with in-memory stores.
- Impacted areas: data layer, API routes, saved searches, jobs feed/detail, onboarding, tracker, test infrastructure, task governance.
- Verification: pending implementation.
- Follow-up: record completed slices and reviewer/QA outcomes here as implementation lands.

## 2026-03-24 - Phase 1 Job Finder System completed
- Scope: implemented a single-user Postgres-backed alert, run orchestration, connector, scoring, jobs feed/detail, onboarding preferences, and tracker persistence slice.
- Why: replace mock-only behavior with a working saved-alert workflow that can create alerts in-app, run immediately, rerun on schedule, and surface persisted job matches.
- Impacted areas:
  - Prisma schema, Postgres container workflow, seed data, and runtime env scaffolding
  - connector fixtures plus normalization for Greenhouse, Ashby, SmartRecruiters, and Workable
  - deterministic scoring, dedupe, and run orchestration services
  - DB-backed saved-search, jobs, tracker, candidate profile, and cron API routes
  - saved alerts UI, jobs feed/detail UI, onboarding persistence, and tracker data loading
  - Vitest connector/scoring tests and Playwright localhost QA
- Verification:
  - `npm run typecheck`
  - `node_modules\\.bin\\vitest.cmd run`
  - `node_modules\\.bin\\playwright.cmd test`
  - `node_modules\\.bin\\next.cmd build`
  - `node_modules\\.bin\\tsx.cmd run-alerts-once.ts`
- Follow-up:
  - replace manual Google font links with `next/font`
  - expand automated coverage to route-level DB integration tests
  - move Prisma seed configuration from `package.json#prisma` to `prisma.config.ts` before Prisma 7


## 2026-03-24 - Phase 2 Resume-Aware Matching completed
- Scope: added resume upload/parsing, wildcard alert retrieval for all related jobs, AI ranking overlays, worker-backed processing, and the corresponding UI/API updates.
- Why: Phase 1 only persisted matched jobs and had no resume intake or AI explanation layer, which blocked the intended resume-aware ranking workflow.
- Impacted areas:
  - Prisma schema and local DB sync for resumes, parse runs, alert jobs, worker jobs, and repurposed job matches
  - storage abstraction for local dev and S3-compatible production targets
  - OpenAI-backed structured resume parsing and AI job ranking with heuristic fallback behavior
  - wildcard keyword retrieval semantics and alert persistence of all related jobs
  - onboarding resume library, saved alert resume selection, single-list jobs feed sorting, and job detail AI explanation UI
  - local worker drain behavior, CLI worker execution, Vitest coverage, and Playwright localhost QA
- Verification:
  - `npm run typecheck`
  - `node_modules\.bin\vitest.cmd run`
  - `npm run build`
  - `node_modules\.bin\playwright.cmd test`
  - `node_modules\.bin\tsx.cmd scripts/run-alerts-once.ts`
  - `npx prisma db push --accept-data-loss`
  - `npm run db:seed`
- Follow-up:
  - move Prisma seed configuration into `prisma.config.ts`
  - replace manual Google font links with `next/font`
  - add deeper DB integration tests around saved-search creation, resume parsing state transitions, and worker retries


## 2026-03-24 - Saved search stale-data refresh fix completed
- Scope: fixed stale saved-search and job-feed route data after alert create/delete/toggle/run mutations.
- Why: deleting alerts in the UI updated local state, but app-router route payloads could remain stale across navigation and temporarily show deleted alerts or their jobs.
- Impacted areas:
  - saved-search client mutation flow and error handling
  - jsdom mutation-refresh tests
  - localhost Playwright regression coverage for delete -> jobs -> saved searches navigation
- Verification:
  - `npm run typecheck`
  - `node_modules\.bin\vitest.cmd run`
  - `node_modules\.bin\playwright.cmd test`
- Follow-up:
  - if similar stale navigation shows up elsewhere, move the same refresh pattern into other app-router mutation surfaces or add server-side path revalidation

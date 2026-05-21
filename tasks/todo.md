# Job Applier OS - Task Tracker

## Phase 1 Job Finder System
- [x] Write Phase 1 implementation checklist
- [x] Create governance records: `tasks/history.md`, `tasks/changes/`, `tasks/backlog.md`, `tasks/lessons.md`
- [x] Add Postgres + Prisma scaffolding, schema, Docker-backed local database flow, and seed data
- [x] Add alert, run, job, match, application, and candidate profile persistence services
- [x] Add fixture-backed ATS connector layer for Greenhouse, Ashby, SmartRecruiters, and Workable
- [x] Add normalization, dedupe, scoring, and alert run orchestration shared by immediate and scheduled runs
- [x] Replace mock API routes with DB-backed routes for saved searches, runs, jobs, job actions, applications, tracker metrics, candidate profile, and cron
- [x] Replace mock server page data with DB-backed page loading
- [x] Upgrade Saved Searches UI to a real alert builder with immediate first run and run-state polling
- [x] Upgrade Job Feed and Job Detail UI to show persisted matches, rationale, filters, and apply tracking
- [x] Persist onboarding preferences to candidate profile storage
- [x] Back tracker with persisted applications and stage updates
- [x] Add local scheduled runner and hosted cron entrypoint
- [x] Add unit/integration tests for connectors, scoring, routes, and orchestration
- [x] Add Playwright localhost QA coverage for alert creation, run completion, feed loading, detail loading, and tracker loading
- [x] Run reviewer pass, QA pass, and record findings in change log + history
- [x] Record final verification and follow-ups

## Existing Stabilization Work
- [x] Align semantic theme tokens with `components.json`
- [x] Backport checked-in UI primitives to Tailwind 3 syntax
- [x] Restore ref forwarding on shared form controls
- [x] Add scoped typecheck and UI verification guard

## Review
- Staff review findings applied:
  - force all DB-backed API routes dynamic so production build does not prerender them
  - isolate QA and build outputs with separate Next `distDir` values to avoid locked `.next` artifacts
  - keep connector runs fixture-backed by default so local verification is deterministic
- Verification completed:
  - `npm run typecheck`
  - `node_modules\\.bin\\vitest.cmd run`
  - `node_modules\\.bin\\playwright.cmd test`
  - `node_modules\\.bin\\next.cmd build`
  - `node_modules\\.bin\\tsx.cmd run-alerts-once.ts`
- Residual follow-up:
  - `src/app/layout.tsx` still emits Next font warnings because Google font links are injected manually


## Phase 2 Resume-Aware Matching and Wildcard Alert Retrieval
- [x] Write Phase 2 implementation checklist
- [x] Add Phase 2 backlog items and mark them picked for Phase 2 / Sprint 2
- [x] Extend Prisma schema with resume, parse-run, alert-job, worker-job, and AI-ranking persistence
- [x] Add S3-ready storage abstraction with local disk dev storage
- [x] Add PDF resume upload, parse queueing, structured parsing, and default/per-alert resume selection
- [x] Change alert filters from `jobTitles` to `keywords` with backward-compatible coercion
- [x] Change alert retrieval to persist all related jobs and layer AI ranking on top
- [x] Add worker-backed `search_run`, `resume_parse`, and `ai_match` execution plus local worker drain behavior
- [x] Update saved searches UI, onboarding, job feed, and job detail screens for resume-aware wildcard retrieval
- [x] Add unit coverage for wildcard retrieval and heuristic AI parsing/ranking
- [x] Add localhost Playwright coverage for resume upload, alert creation, run completion, and job detail loading
- [x] Run DB sync, seed, typecheck, unit tests, production build, worker script, and localhost E2E QA
- [x] Record reviewer/QA outcomes and follow-ups in history + change log

## Phase 2 Review
- Staff review findings applied:
  - keep `JobMatch` backward-compatible with existing Phase 1 rows by making the new alert-job relation nullable and adding JSON defaults
  - lazy-load the PDF parser so server components do not crash at startup in dev or QA
  - drain local worker jobs in repeated passes so queued follow-up work completes without a separate worker process during localhost usage
- QA outcomes:
  - verified the site loads on localhost with the updated resume and alert flows
  - verified PDF upload, alert creation, immediate run, feed loading, and job detail loading through Playwright
  - added exact-change tests for wildcard retrieval semantics and heuristic resume parsing/ranking
- Residual follow-up:
  - `src/app/layout.tsx` still emits existing Next font warnings because fonts are linked manually
  - Prisma still warns that `package.json#prisma` should move to `prisma.config.ts` before Prisma 7

## Phase 3 Live Connectors, Localhost Cron, Apply Flow & Cleanup
- [x] Remove `CONNECTOR_MODE` env gate from `src/lib/job-finder/connectors.ts` — live vs fixture now controlled per `SourceCatalog.useFixtures` in DB
- [x] Add `src/instrumentation.ts` with `setInterval` scheduler — enable with `CRON_ENABLED=true` and `CRON_INTERVAL_SECONDS`
- [x] Enable `instrumentationHook: true` in `next.config.mjs`
- [x] Remove apply guard from `updateApplicationStage` in `service.ts` — `applied` stage now allowed; sets `appliedAt` timestamp
- [x] Migrate Inter font to `next/font/google` in `src/app/layout.tsx` — eliminates Google Fonts CDN warning
- [x] Move Prisma seed config from `package.json#prisma` to `prisma/prisma.config.ts` — eliminates Prisma 7 deprecation warning
- [x] Update `.env.example` with new `CRON_ENABLED` and `CRON_INTERVAL_SECONDS` vars; document `CONNECTOR_MODE` removal

## Phase 3 Review
- Verification completed:
  - `npm run typecheck` — clean
  - `npm test` — 12 tests passing (scoring, connectors, ai, saved-searches-client)
- Notes:
  - Prisma 6 `defineConfig` only supports `schema` — `migrate.seed` is a Prisma 7 feature; seed command stays in `package.json#prisma` for now; `prisma/prisma.config.ts` created for forward-compatibility and eliminates the `--version` warning
  - `CONNECTOR_MODE` env var is now obsolete; live mode is per-catalog via `SourceCatalog.useFixtures = false` in DB
  - Localhost cron is opt-in via `CRON_ENABLED=true` in `.env.local`; safe to leave off in CI

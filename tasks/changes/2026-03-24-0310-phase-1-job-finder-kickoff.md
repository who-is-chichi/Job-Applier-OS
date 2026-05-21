# Phase 1 Job Finder System - Kickoff

## Intent
- Replace the current mock-backed job finder surfaces with a persisted Phase 1 slice centered on saved alerts, alert runs, matched jobs, and tracker state.

## Planned Scope
- Governance records and append-only project tracking
- Postgres + Prisma data layer
- Curated ATS connector MVP
- Deterministic matching and scoring
- Saved alert creation with immediate first run
- Scheduled re-runs every 8 hours
- DB-backed feed, detail, onboarding, and tracker flows
- Unit/integration/E2E coverage

## Implementation Summary
- Added Postgres + Prisma schema, a Docker-backed local database flow, a seed script, and runtime env scaffolding.
- Added deterministic connector, normalization, dedupe, scoring, and alert run orchestration services for Greenhouse, Ashby, SmartRecruiters, and Workable.
- Replaced mock route handlers and server page data with persisted saved-search, jobs, detail, tracker, candidate profile, and cron flows.
- Rebuilt the saved-alert UI around a real alert form that saves to Postgres and immediately triggers its first run.
- Updated jobs feed/detail and onboarding screens to use persisted data and added tracker creation from job detail.
- Added Vitest tests for connector normalization and scoring plus Playwright localhost QA for alert creation, feed loading, detail loading, and tracker flow.

## Migration Notes
- Local Postgres runs through `docker compose up -d postgres`.
- Schema sync uses `node_modules\\.bin\\prisma.cmd db push`.
- Seed data uses `node_modules\\.bin\\tsx.cmd db-seed.ts`.
- Local runner uses `node_modules\\.bin\\tsx.cmd run-alerts-once.ts`.
- Build and QA use isolated Next output directories to avoid `.next` lock conflicts.

## Tests Run
- `npm run typecheck`
- `node_modules\\.bin\\vitest.cmd run`
- `node_modules\\.bin\\playwright.cmd test`
- `node_modules\\.bin\\next.cmd build`
- `node_modules\\.bin\\tsx.cmd run-alerts-once.ts`

## Reviewer Notes
- Staff review required forcing all DB-backed API routes dynamic to prevent Next from prerendering them during build.
- Staff review also required isolating QA/build outputs with custom `NEXT_DIST_DIR` values because another local process had a locked `.next` directory.
- Deterministic fixture mode was kept as the default connector mode so local QA does not depend on live third-party network access.

## QA Findings
- Localhost flow passed: create alert -> persist alert -> run alert -> load jobs -> open job detail -> add to tracker.
- Connector normalization and scoring edge cases passed under Vitest.
- Production build passed after dynamic-route fixes.
- Remaining warning: `src/app/layout.tsx` still uses manual Google font links and produces Next font warnings.

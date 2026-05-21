# Lessons

## 2026-03-24
- When the user asks for governance, add append-only `history`, per-change records, and backlog tracking before feature code.
- When the user asks for subagents, structure implementation and verification work into explicit engineering, reviewer, and QA lanes and record their outputs.
- When the user asks for QA ownership, include localhost loading checks and tests for the exact changed behavior plus edge cases.
- When DB-backed API routes are introduced in Next app router, force them dynamic so production build does not try to prerender them.
- When local QA shares a workspace with another running Next process, isolate verification with a separate `NEXT_DIST_DIR` so `.next` locks do not block tests.


## 2026-03-24 - Phase 2 corrections
- When adding stricter Prisma fields to tables that already contain rows, preserve backward compatibility first; make new relations nullable or add defaults before pushing the schema in a shared local DB.
- When a Node-only parser library is only needed inside background work, lazy-load it inside the execution function instead of importing it at module load time from code paths used by server-rendered pages.
- When emulating background workers inside Next local development, a single detached worker pass is not enough; drain follow-up queued jobs in repeated passes so chained work like `search_run -> ai_match` actually completes.
- When shell-editing files on Windows, avoid PowerShell `Set-Content` defaults for source files unless the encoding is forced; otherwise UTF-16 output can silently break the Next build.


## 2026-03-24 - Saved search stale-data fix
- When client mutations update server-backed app-router pages, optimistic local state is not enough; refresh the route after successful mutations so navigation does not reuse stale route payloads.
- When Playwright tests share a single local Postgres instance, run them with one worker or isolate their data explicitly; parallel workers can create false regressions from cross-test interference.

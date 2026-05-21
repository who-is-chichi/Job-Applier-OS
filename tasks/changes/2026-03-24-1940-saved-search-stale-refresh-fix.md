# 2026-03-24 19:40 - Saved Search Stale Refresh Fix

## Intent
Fix the stale app-router data issue where deleted or rerun alerts could still appear in Saved Searches or Job Feed after navigation even though Postgres state was already correct.

## Implementation Summary
- added `router.refresh()` after successful alert delete, create, toggle, and run mutations in the saved-search client
- stopped optimistic delete from masking server failures by checking `response.ok` and surfacing an inline mutation error
- added jsdom coverage for delete/toggle/run refresh behavior
- added localhost Playwright coverage for the exact delete -> jobs -> saved searches regression flow
- set Playwright to one worker to avoid false failures from shared local DB mutations

## Tests Run
- `npm run typecheck`
- `node_modules\.bin\vitest.cmd run`
- `node_modules\.bin\playwright.cmd test`

## QA Findings
- confirmed the DB delete path was already correct; the bug was stale route data reuse
- confirmed deleted alerts no longer reappear in Saved Searches or Job Feed after navigation

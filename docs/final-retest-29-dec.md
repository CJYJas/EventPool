# Final re-test — 29 December 2026

**Executed by:** WEI XIN — QA Engineer (M9)
**Build under test:** `main @ 2de44b6` (defect-status upload) plus the legacy-modal cleanup commit
**Environment:** live site `https://event-pool.vercel.app/` · live API `https://eventpool-backend-sazw.onrender.com` · local build of the repository tree

## What was re-tested

| # | Check | How | Result |
| --- | --- | --- | --- |
| 1 | BUG-004 — resource records on the live site | Opened the live site signed out → Marketplace → page reads "Showing 1–7 of 7 resources" with 7 distinct names and no `TEST_` prefix | **Pass** — see `browser-marketplace-7-resources.png` |
| 2 | BUG-004 — club records | `GET /api/clubs` | **Pass** — 4 clubs, unique names; one inactive account (`Drama & Theater Society`) kept on purpose for the disabled-login check |
| 3 | BUG-007 — password fixtures in the source tree | `grep -rn password123 src/` and inspection of `Club` in `src/types/eventpool.ts` | **Pass** — 0 hits; `Club` has no password member |
| 4 | BUG-007 — password string in the shipped bundle | `npm run build`, then `grep -rn password123 dist/` | **Pass after cleanup** — before the cleanup the literal was still bundled through the legacy `ClubAdminModals.tsx` default (that modal can never open: `createOpen` is never set); the two defaults were cleared and the rebuilt bundle has 0 hits |
| 5 | Code health on the tested tree | `npm run lint` (tsc --noEmit) · `npm run test:frontend` · `npm run build` | **Pass** — 0 errors · 9 tests / 9 pass / 0 fail · build succeeds |

**Not re-run in this pass:** the backend verification script (`npm run test:backend`; needs the backend's own dependencies and a running server), and the concurrency / UAT items, which are unchanged from `final-test-execution-record.md` (13 December 2026: 50 checks, 50 passed, 0 failed).

## Finding raised by this pass — the deployed site is still on the old build

The live page still loads `/assets/index-HCTed3dL.js` — a build that predates the 29 December commits — and that bundle still contains `password123` once. Vercel shows no deployment for the 29 December commits, so the repository is fixed but the deployed site has not been rebuilt.

Impact: none of the fixes from this pass are visible on the live site until it is redeployed. BUG-004 is a data-hygiene item and BUG-007 is a string in a module that cannot render, so no page behaviour is broken by the delay. Action: someone with Vercel access redeploys the project, then the same checks are repeated.

## Evidence

- `evidence/screenshots/sprint-2/browser-marketplace-7-resources.png` — Marketplace, signed out, 29 Dec 2026, 1440×900
- `evidence/screenshots/sprint-2/browser-home-signed-out.png` — home page, signed out, same session

## Observation logged while spot-checking the public pages (Minor, not raised as a defect)

The signed-out home page shows **14.4 kg** for "Estimated Reused-Resource Weight" while the Sustainability page shows **14 kg** for the same metric (`weightReused` = 14.4 from the API; the home page prints it as returned, the Sustainability page applies `Math.round`). Same source data, different rounding. No figure is wrong on its own; the two pages simply do not show the same string. Suggested follow-up: round both the same way. Not submitted as a defect so the register stays at 0 open before submission.

## Observation from the signed-out club directory (candidate BUG-016, Minor)

While signed out, the Clubs page shows **Borrowing Requests 0 / Pending 0 / Completed 0** over a list of 4 clubs, and 0 / 0 / 0 in every club row. The same site states 6 completed cycles on the Sustainability page. Checked through the API with the club-rep UAT account: `GET /api/borrowing-requests` returns 10 records — 6 Completed, 2 Borrowed, 1 Cancelled, 1 Rejected.

Cause: `ClubsPage` totals come from the account-scoped `requests` list, which is only loaded once a user is signed in; for a signed-out visitor the empty list is rendered as 0. Same class as BUG-015 (figures depend on login state) — the 29 Dec note for BUG-015 records a fix for the home page only.

Evidence: `evidence/screenshots/sprint-2/browser-clubs-signed-out.png`.

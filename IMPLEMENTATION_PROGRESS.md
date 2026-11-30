# Peylora Frontend Implementation Progress

## Status

PRs #70-#77 have been merged, covering reconciliation evidence controls,
responsive workspace navigation, authentication and visual-system polish,
Admin and Customer query-state migrations, Transactions query state, and
protected-route viewport coverage and Provider Transaction history UI.
Current work is on `frontend/admin-settlement-resolution-ui`.

## Completed

- Inspected repository architecture, routes, auth, API contracts, domain ADRs and frontend baseline.
- Verified the existing frontend production build.
- Created a feature branch for implementation.
- Pinned approved runtime dependencies and upgraded Vite to 8.4.0.
- Installed React Query, React Hook Form, Zod and the initial Vitest/RTL/Playwright test stack.
- Added a shared TanStack Query provider.
- Updated report downloads to share refresh-token behavior with the JSON API client.
- Added original Peylora SVG icon, wordmark and favicon assets.
- Updated document metadata and replaced visible Peyflow/Ledgerline branding on the major public and shell surfaces.
- Began a premium light-first brand and responsive layout layer.
- Rebuilt the public homepage around collection, provider confirmation, settlement evidence and bank deposits.
- Added a merchant reconciliation workspace using existing settlement evidence, matching, deposit and snapshot endpoints.
- Fixed the partially paid invoice filter, Payment Link use mode display and creation, and the Admin webhook response mismatch.
- Removed invoice-total and invoice-date customer metrics that could be mistaken for revenue or last payment.
- Added an operations snapshot and audited failed-webhook retry workflow to the existing Admin console.
- Added accessible modal focus containment and Escape handling.
- Added Playwright public-route coverage and separated it from Vitest collection.
- Opened GitHub issue #59 for the missing merchant Provider Transaction collection endpoint.
- Verified PR #70's download and bank-account registration paths and request fields against the existing merchant-authorized routes and validators.
- Added mobile workspace navigation keyboard handling, focus containment/restoration and responsive viewport coverage.
- Aligned the active theme overrides with the charcoal/olive palette in `styles.css`.
- Reworked login/register presentation with a responsive glass card, readable form controls and reduced-motion-aware ambient animation.
- Migrated the Admin console's protected webhook, audit-log and operations data to TanStack Query; audited webhook retries invalidate the related cached views.
- Added unit and browser coverage for Admin role gating, retry payloads and refreshed activity data.
- Moved invoice-linked customer accounting details to an invoice-keyed query and refreshes customer/accounting views after oldest-first credit allocation.
- Added unit and browser coverage for customer accounting refresh after allocation.
- Migrated Transactions filtering, pagination and export progress to shared TanStack Query state while retaining the explicit Payment Request fallback for unavailable Provider Transaction history.
- Added unit and browser coverage for filtering, pagination, retry and CSV export.
- Added authenticated browser viewport coverage for all 12 protected workspace routes at widths from 320px to 1920px.
- Added a separate Provider Transaction history view with field-level unverified evidence labels and retained Payment Requests as a distinct view.

## Current work

- Draft PR #78 adds the Admin-wide settlement exception queue and append-only resolution history UI.

## Pending

- Integrate Provider Transaction history after the merchant-scoped collection API in issue #59 is implemented.
- Add backend support for the Admin-wide exception list and append-only, superseding resolution history after the frontend UI is merged.
- After both frontend features merge, pause frontend feature work and move to the required backend support.
- Continue preparing focused, reviewable pull requests with verification evidence.

## Verification

- `npm --prefix frontend run build`: passing on Vite 8.4.0.
- `npm audit --prefix frontend --omit=dev`: 0 runtime vulnerabilities.
- Browser verification passed for the rebuilt homepage and login at 390px and 375px; no horizontal overflow or console errors were observed.
- `npm --prefix frontend run test:e2e`: passing (24 public/authenticated browser tests).
- `npm --prefix frontend test`: passing (13 tests).
- `npm --prefix frontend run build`: passing after the Admin exception queue UI.
- Protected-route viewport browser checks: passing across 12 routes and 10 widths (320-1920px).
- Lighthouse accessibility audits score 100 for both login and registration pages; their unrelated SEO/agentic discovery failures are unchanged.
- Mobile workspace navigation passes at 320, 375, 390, 768, 900, 901 and 1024px; opening the drawer, Escape dismissal, focus return and resizing to desktop are verified.
- Registration passes browser overflow checks at 320, 375, 390, 768 and 1024px; login passes at 375px. Reduced-motion behavior is verified.
- Authenticated live-backend workflows remain untested because approved credentials are unavailable.

## Known issues

- No Provider Transaction collection endpoint was found during source inspection; Transactions may require a backend issue or contract completion.
- Settlement exception resolution currently lacks an Admin-wide list endpoint and does not support append-only superseding decisions.
- Team/workspace invitation APIs were not found; Team screens must remain informational or unimplemented.
- Invoice status precedence for overdue versus partially paid is still unresolved in domain documentation.
- Existing `sessionStorage` token handling needs threat-model and browser verification.

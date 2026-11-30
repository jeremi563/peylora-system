# Peylora Frontend Implementation Progress

## Status

Implementation is in progress on `frontend/peylora-transformation`.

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

## Current work

- Completing responsive and brand usage across authentication, developer and public payment pages.
- Migrating server-state loading to TanStack Query.
- Completing browser verification for authenticated merchant and operator routes.
- Dashboard server-state loading is now handled by TanStack Query.
- Analytics dashboard reads and report downloads now use TanStack Query state primitives.
- Notifications reads and read-state mutations now use TanStack Query.
- Invoice list/detail/create/status/payment-link operations now use TanStack Query mutations and cache invalidation.
- Payment Link list/create/deactivate operations now use TanStack Query mutations and cache invalidation.
- Payment Request list/detail/create operations now use TanStack Query; pending details poll through Query refetch intervals.
- Fixed direct root navigation so unauthenticated users load `/home` instead of being sent through the protected workspace to login.
- Updated 404 return navigation to use the public homepage.
- Added invoice-derived customer discovery and a customer-credit/oldest-first allocation accounting view using existing accounting APIs.
- Added a read-only merchant profile section to Settings using the existing protected merchant profile API.
- Added bank-account registration and original settlement-evidence download to Reconciliation.
- Migrating the dashboard from component-owned loading to TanStack Query.

## Pending

- Fix and test responsive navigation and all protected route shells.
- Correct Transactions to represent actual Provider Transactions/Payment Attempts contracts.
- Complete TanStack Query migration for high-churn merchant pages.
- Add customer credit and allocation views where the backend supports them.
- Complete settlement exception resolution interfaces for the role that can resolve them.
- Add authenticated component/browser tests using isolated approved test credentials or fixtures.
- Run axe-core accessibility checks.
- Run Playwright at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 widths.
- Prepare focused pull requests and implementation evidence.

## Verification

- `npm --prefix frontend run build`: passing on Vite 8.4.0.
- `npm audit --prefix frontend --omit=dev`: 0 runtime vulnerabilities.
- Browser verification passed for the rebuilt homepage and login at 390px and 375px; no horizontal overflow or console errors were observed.
- Playwright public-route tests pass.
- Vitest component tests pass.
- Production build passes.
- npm audit reports zero vulnerabilities.

## Known issues

- No Provider Transaction collection endpoint was found during source inspection; Transactions may require a backend issue or contract completion.
- Team/workspace invitation APIs were not found; Team screens must remain informational or unimplemented.
- Invoice status precedence for overdue versus partially paid is still unresolved in domain documentation.
- Existing `sessionStorage` token handling needs threat-model and browser verification.
- Browser-generated `.playwright-mcp/` artifacts remain untracked and are not owned by this implementation work.

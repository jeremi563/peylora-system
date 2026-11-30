import { test, expect } from "@playwright/test";

const viewports = [320, 375, 390, 768, 900, 901, 1024, 1280, 1440, 1920];
const protectedRoutes = [
  { path: "/", title: "Overview" },
  { path: "/payments", title: "Payments" },
  { path: "/transactions", title: "Transactions" },
  { path: "/invoices", title: "Invoices" },
  { path: "/payment-links", title: "Payment links" },
  { path: "/customers", title: "Customers" },
  { path: "/reconciliation", title: "Reconciliation" },
  { path: "/analytics", title: "Analytics" },
  { path: "/notifications", title: "Notifications" },
  { path: "/subscription", title: "Subscription" },
  { path: "/settings", title: "Settings" },
  { path: "/admin", title: "Admin" }
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("user", JSON.stringify({
      name: "Test Operator",
      email: "operator@example.test",
      merchantId: "test-merchant",
      role: "ADMIN"
    }));
    sessionStorage.setItem("accessToken", "e2e-admin-token");
  });
  await page.route("http://localhost:5000/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    const responses = {
      "/health": { status: "healthy" },
      "/api/v1/notifications": { notifications: [], unreadCount: 0 },
      "/api/v1/merchants/test-merchant": { merchant: { business_name: "Test Merchant" } },
      "/api/v1/payments": { payments: [], pagination: { page: 1, limit: 25, total: 0, pages: 0 } },
      "/api/v1/invoices": { invoices: [], pagination: { page: 1, limit: 25, total: 0, pages: 0 } },
      "/api/v1/payment-links": { paymentLinks: [] },
      "/api/v1/analytics/dashboard": {
        dashboard: {
          summary: {},
          series: [],
          statusBreakdown: [],
          range: { from: "2026-11-01", to: "2026-11-30" }
        }
      },
      "/api/v1/settlement-evidence/profiles": { profiles: [] },
      "/api/v1/settlement-evidence/imports": { evidenceImports: [] },
      "/api/v1/settlement-matching/matches": { matches: [] },
      "/api/v1/settlement-matching/exceptions": { exceptions: [] },
      "/api/v1/settlement/bank-accounts": { bankAccounts: [] },
      "/api/v1/settlement/bank-deposits": { deposits: [] },
      "/api/v1/settlement-reconciliation-runs": { runs: [] },
      "/api/v1/admin/webhook-events": { events: [] },
      "/api/v1/admin/audit-logs": { auditLogs: [] },
      "/api/v1/admin/operations": { operations: {} }
    };

    await route.fulfill({
      json: responses[pathname] || {}
    });
  });
});

for (const { path, title } of protectedRoutes) {
  test(`${title} workspace route fits supported viewports`, async ({ page }) => {
    await page.setViewportSize({ width: viewports[0], height: 900 });
    await page.goto(path);
    await expect(page.locator(".topbar-title h1")).toHaveText(title);

    for (const width of viewports) {
      await page.setViewportSize({ width, height: 900 });
      const dimensions = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth
      }));

      expect(
        Math.max(dimensions.documentWidth, dimensions.bodyWidth),
        `${path} overflows at ${width}px`
      ).toBeLessThanOrEqual(dimensions.clientWidth);
    }
  });
}

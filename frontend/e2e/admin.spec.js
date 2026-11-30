import { test, expect } from "@playwright/test";

test("admin webhook retry refreshes the audited activity view", async ({ page }) => {
  let webhookStatus = "FAILED";
  let webhookListRequests = 0;
  await page.addInitScript(() => {
    sessionStorage.setItem("user", JSON.stringify({
      name: "Test Operator",
      email: "operator@example.test",
      role: "ADMIN"
    }));
    sessionStorage.setItem("accessToken", "e2e-admin-token");
  });
  await page.route("http://localhost:5000/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/health") {
      await route.fulfill({ json: { status: "healthy" } });
      return;
    }
    if (pathname === "/api/v1/admin/webhook-events") {
      webhookListRequests += 1;
      await route.fulfill({
        json: {
          events: [{
            id: "event-1",
            source: "Safaricom",
            event_type: "mpesa.callback",
            status: webhookStatus,
            retry_count: 1,
            created_at: "2026-11-30T08:00:00Z"
          }]
        }
      });
      return;
    }
    if (pathname === "/api/v1/admin/audit-logs") {
      await route.fulfill({
        json: {
          auditLogs: [{
            id: "audit-1",
            user_name: "Test Operator",
            action: "Callback received",
            action_type: "webhook",
            created_at: "2026-11-30T08:00:00Z"
          }]
        }
      });
      return;
    }
    if (pathname === "/api/v1/admin/operations") {
      await route.fulfill({ json: { operations: { pendingCallbacks: 2 } } });
      return;
    }
    if (pathname === "/api/v1/admin/webhook-events/event-1/retry") {
      webhookStatus = "PROCESSED";
      await route.fulfill({ json: { event: { id: "event-1", status: webhookStatus } } });
      return;
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${pathname}` } });
  });

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "System activity" })).toBeVisible();
  await expect(page.getByText("Callback received")).toBeVisible();
  await expect(page.getByText("2", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Retry" }).click();
  await page.getByRole("textbox", { name: "Reason" }).fill("Verified provider event");
  await page.getByRole("textbox", { name: "Supporting evidence" }).fill("Provider response reviewed");
  await page.getByRole("button", { name: "Retry webhook" }).click();

  await expect(page.getByText("PROCESSED")).toBeVisible();
  await expect.poll(() => webhookListRequests).toBe(2);
});

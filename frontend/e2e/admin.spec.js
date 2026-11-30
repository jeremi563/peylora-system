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

test("admin exception queue records decisions without financial mutation requests", async ({ page }) => {
  const history = [];
  const decisionRequests = [];
  const writeRequests = [];
  const requestedStatuses = [];
  const exception = {
    id: "exception-1",
    merchantId: "merchant-1",
    merchantName: "Acme Stores",
    type: "AMOUNT_MISMATCH",
    status: "OPEN",
    details: "Settlement total differs from provider-reported amount.",
    evidenceDetails: "Settlement statement lists KES 4,000.",
    conflictDetails: "Provider transaction total is KES 3,900.",
    createdAt: "2026-11-29T10:00:00Z"
  };
  await page.addInitScript(() => {
    sessionStorage.setItem("user", JSON.stringify({
      name: "Test Operator",
      email: "operator@example.test",
      role: "ADMIN"
    }));
    sessionStorage.setItem("accessToken", "e2e-admin-token");
  });
  await page.route("http://localhost:5000/**", async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    if (request.method() !== "GET" && pathname.startsWith("/api/v1/")) writeRequests.push(pathname);
    if (pathname === "/health") {
      await route.fulfill({ json: { status: "healthy" } });
      return;
    }
    if (pathname === "/api/v1/admin/settlement-exceptions" && request.method() === "GET") {
      requestedStatuses.push(searchParams.get("status"));
      await route.fulfill({
        json: {
          exceptions: [{
            ...exception,
            status: history.at(-1)?.resolution || "OPEN",
            resolutionHistory: history
          }],
          pagination: { page: Number(searchParams.get("page") || 1), pages: 1, total: 1 }
        }
      });
      return;
    }
    if (pathname === "/api/v1/admin/settlement-exceptions/exception-1/resolve" && request.method() === "POST") {
      const decision = request.postDataJSON();
      decisionRequests.push(decision);
      history.push({
        id: `decision-${history.length + 1}`,
        ...decision,
        actorName: "Test Operator",
        createdAt: `2026-11-${29 + history.length}T12:00:00Z`
      });
      await route.fulfill({ json: { exception: { ...exception, status: decision.resolution } } });
      return;
    }
    if (pathname === "/api/v1/admin/webhook-events") {
      await route.fulfill({ json: { events: [] } });
      return;
    }
    if (pathname === "/api/v1/admin/audit-logs") {
      await route.fulfill({ json: { auditLogs: [] } });
      return;
    }
    if (pathname === "/api/v1/admin/operations") {
      await route.fulfill({ json: { operations: {} } });
      return;
    }
    if (pathname === "/api/v1/notifications") {
      await route.fulfill({ json: { notifications: [], unreadCount: 0 } });
      return;
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${pathname}` } });
  });

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Settlement exceptions" })).toBeVisible();
  await expect(page.getByText("Acme Stores")).toBeVisible();
  await expect(page.getByText("Provider transaction total is KES 3,900.")).toBeVisible();
  await expect.poll(() => requestedStatuses[0]).toBe("OPEN");
  await expect(page.getByText(/Decisions are record-only/)).toBeVisible();
  await page.getByLabel("Exception status").selectOption("ALL");

  await page.getByRole("button", { name: "Record decision" }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Record decision" })).toBeDisabled();
  await dialog.getByLabel("Reason", { exact: false }).fill("Provider evidence confirms a discrepancy");
  await dialog.getByLabel("Supporting evidence", { exact: false }).fill("Provider statement reference PS-902");
  await dialog.getByRole("button", { name: "Record decision" }).click();

  await expect(page.getByText("Provider evidence confirms a discrepancy")).toBeVisible();
  await expect(page.getByRole("button", { name: "Record superseding decision" })).toBeVisible();
  await page.getByRole("button", { name: "Record superseding decision" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Decision").selectOption("DISMISSED");
  await dialog.getByLabel("Reason", { exact: false }).fill("Further review found a false positive");
  await dialog.getByLabel("Supporting evidence", { exact: false }).fill("Reconciliation reference RF-204");
  await dialog.getByRole("button", { name: "Record decision" }).click();

  await expect(page.getByText("Provider evidence confirms a discrepancy")).toBeVisible();
  await expect(page.getByText("Further review found a false positive")).toBeVisible();
  expect(history).toHaveLength(2);
  expect(decisionRequests.map(({ resolution, reason, supportingEvidence, merchantId }) => ({
    resolution, reason, supportingEvidence, merchantId
  }))).toEqual([
    {
      resolution: "RESOLVED",
      reason: "Provider evidence confirms a discrepancy",
      supportingEvidence: "Provider statement reference PS-902",
      merchantId: "merchant-1"
    },
    {
      resolution: "DISMISSED",
      reason: "Further review found a false positive",
      supportingEvidence: "Reconciliation reference RF-204",
      merchantId: "merchant-1"
    }
  ]);
  expect(decisionRequests.every((request) => Object.keys(request).sort().join(",") === "merchantId,reason,resolution,supportingEvidence")).toBe(true);
  expect(writeRequests).toEqual([
    "/api/v1/admin/settlement-exceptions/exception-1/resolve",
    "/api/v1/admin/settlement-exceptions/exception-1/resolve"
  ]);
});

test("non-admin users cannot load the admin exception collection", async ({ page }) => {
  let adminCollectionRequests = 0;
  await page.addInitScript(() => {
    sessionStorage.setItem("user", JSON.stringify({
      name: "Merchant User",
      email: "merchant@example.test",
      role: "MERCHANT"
    }));
    sessionStorage.setItem("accessToken", "e2e-merchant-token");
  });
  await page.route("http://localhost:5000/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/v1/admin/settlement-exceptions") adminCollectionRequests += 1;
    if (pathname === "/api/v1/notifications") {
      await route.fulfill({ json: { notifications: [], unreadCount: 0 } });
      return;
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${pathname}` } });
  });

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Access restricted" })).toBeVisible();
  expect(adminCollectionRequests).toBe(0);
});

import { test, expect } from "@playwright/test";

async function authenticateMerchant(page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("user", JSON.stringify({
      name: "Test Merchant",
      email: "merchant@example.test",
      merchantId: "test-merchant",
      role: "MERCHANT"
    }));
    sessionStorage.setItem("accessToken", "e2e-access-token");
  });
}

test("keeps unavailable Provider Transactions separate from Payment Requests and preserves export", async ({ page }) => {
  await authenticateMerchant(page);
  await page.route("http://localhost:5000/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") {
      await route.fulfill({ json: { status: "healthy" } });
      return;
    }
    if (url.pathname === "/api/v1/notifications") {
      await route.fulfill({ json: { notifications: [], unreadCount: 0 } });
      return;
    }
    if (url.pathname === "/api/v1/transactions") {
      await route.fulfill({ status: 404, json: { message: "Not Found" } });
      return;
    }
    if (url.pathname === "/api/v1/payments") {
      const pageNumber = Number(url.searchParams.get("page") || 1);
      const status = url.searchParams.get("status") || "ALL";
      const search = url.searchParams.get("search") || "NONE";
      await route.fulfill({
        json: {
          payments: [{
            id: `${pageNumber}-${status}-${search}`,
            reference: `REQ-${pageNumber}-${status}-${search}`,
            phone_number: "0712345678",
            amount: 100,
            status: status === "ALL" ? "PENDING" : status,
            created_at: "2026-11-30T08:00:00Z"
          }],
          pagination: { page: pageNumber, pages: 2, total: 30 }
        }
      });
      return;
    }
    if (url.pathname === "/api/v1/analytics/reports/transactions") {
      await route.fulfill({ contentType: "text/csv", body: "reference,amount\nREQ-1,100\n" });
      return;
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${url.pathname}` } });
  });

  await page.goto("/transactions");
  await expect(page.getByRole("button", { name: "Provider Transactions" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Provider Transaction history unavailable" })).toBeVisible();
  await expect(page.getByText(/Payment Requests are a separate record type and are not shown here/)).toBeVisible();
  await expect(page.getByText(/REQ-/)).toHaveCount(0);

  await page.getByRole("button", { name: "Payment Requests" }).click();
  await expect(page.getByText("REQ-1-ALL-NONE")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Payment Request" })).toBeVisible();
  await page.getByPlaceholder("Search reference, phone or receipt").fill("INV-002");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("REQ-1-ALL-INV-002")).toBeVisible();
  await page.getByLabel("Status").selectOption("FAILED");
  await expect(page.getByText("REQ-1-FAILED-INV-002")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("REQ-2-FAILED-INV-002")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^transactions-.*\.csv$/);
});

test("provider collection applies filters and pagination without mixing Payment Requests", async ({ page }) => {
  await authenticateMerchant(page);
  const providerRequests = [];
  await page.route("http://localhost:5000/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") {
      await route.fulfill({ json: { status: "healthy" } });
      return;
    }
    if (url.pathname === "/api/v1/notifications") {
      await route.fulfill({ json: { notifications: [], unreadCount: 0 } });
      return;
    }
    if (url.pathname === "/api/v1/transactions") {
      providerRequests.push(url.searchParams);
      const pageNumber = Number(url.searchParams.get("page") || 1);
      await route.fulfill({
        json: {
          transactions: [{
            id: `provider-${pageNumber}`,
            providerReference: `PR-${pageNumber}`,
            receipt: "RCP-908",
            receivedAmount: 125,
            providerOutcome: "SUCCESS",
            transactionDate: "2026-11-29T10:00:00Z",
            verificationStatus: "UNVERIFIED",
            unverifiedCallbackFields: ["providerReference", "providerOutcome", "receipt", "transactionDate"]
          }, {
            id: `provider-unverified-amount-${pageNumber}`,
            providerReference: `PR-U-${pageNumber}`,
            receipt: "RCP-909",
            receivedAmount: 85,
            providerOutcome: "FAILED",
            transactionDate: "2026-11-28T10:00:00Z",
            verificationStatus: "MATCH",
            unverifiedCallbackFields: ["receivedAmount"]
          }],
          pagination: { page: pageNumber, pages: 2, total: 30 }
        }
      });
      return;
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${url.pathname}` } });
  });

  await page.goto("/transactions");
  await expect(page.getByText("PR-1")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Amount received" })).toBeVisible();
  await expect(page.getByText("Unverified callback-reported")).toHaveCount(5);
  await expect(page.getByRole("row", { name: /PR-1/ }).getByText("Unverified callback-reported")).toHaveCount(4);
  await expect(page.getByRole("row", { name: /PR-U-1/ }).getByText("Unverified callback-reported")).toHaveCount(1);
  await page.getByRole("textbox", { name: "Search provider reference or receipt" }).fill("PR-9");
  await page.getByLabel("Provider outcome").selectOption("SUCCESS");
  await page.getByLabel("Verification status").selectOption("MISMATCH");
  await page.getByLabel("From date").fill("2026-11-01");
  await page.getByLabel("To date").fill("2026-11-30");
  await page.getByRole("button", { name: "Apply filters" }).click();

  await expect(page.getByText("PR-1")).toBeVisible();
  await expect.poll(() => providerRequests.length).toBeGreaterThanOrEqual(2);
  const filterQuery = providerRequests[1];
  expect(filterQuery.get("page")).toBe("1");
  expect(filterQuery.get("limit")).toBe("25");
  expect(filterQuery.get("search")).toBe("PR-9");
  expect(filterQuery.get("providerOutcome")).toBe("SUCCESS");
  expect(filterQuery.get("verificationStatus")).toBe("MISMATCH");
  expect(filterQuery.get("from")).toBe("2026-11-01");
  expect(filterQuery.get("to")).toBe("2026-11-30");

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("PR-2")).toBeVisible();
  await expect.poll(() => providerRequests.length).toBeGreaterThanOrEqual(3);
  expect(providerRequests[2].get("page")).toBe("2");
  expect(providerRequests[2].get("providerOutcome")).toBe("SUCCESS");
});

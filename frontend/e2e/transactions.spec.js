import { test, expect } from "@playwright/test";

test("transaction history applies filters, pagination and CSV export", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("user", JSON.stringify({
      name: "Test Merchant",
      email: "merchant@example.test",
      merchantId: "test-merchant",
      role: "MERCHANT"
    }));
    sessionStorage.setItem("accessToken", "e2e-access-token");
  });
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
  await expect(page.getByRole("heading", { name: "Transactions", level: 2 })).toBeVisible();
  await expect(page.getByText("REQ-1-ALL-NONE")).toBeVisible();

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

import { test, expect } from "@playwright/test";

test("customer accounting refreshes after oldest-first credit allocation", async ({ page }) => {
  let availableCredit = 1000;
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
    const { pathname } = new URL(route.request().url());
    if (pathname === "/health") {
      await route.fulfill({ json: { status: "healthy" } });
      return;
    }
    if (pathname === "/api/v1/notifications") {
      await route.fulfill({ json: { notifications: [], unreadCount: 0 } });
      return;
    }
    if (pathname === "/api/v1/invoices" && route.request().method() === "GET") {
      await route.fulfill({
        json: {
          invoices: [{
            id: "invoice-1",
            customer_name: "Maya Smith",
            customer_phone: "0712345678",
            created_at: "2026-11-30T08:00:00Z"
          }]
        }
      });
      return;
    }
    if (pathname === "/api/v1/invoices/invoice-1") {
      await route.fulfill({
        json: {
          invoice: {
            id: "invoice-1",
            invoice_number: "INV-001",
            customer: { id: "customer-1" },
            accounting: { outstandingAmount: 400 }
          }
        }
      });
      return;
    }
    if (pathname === "/api/v1/customers/customer-1/accounting") {
      await route.fulfill({
        json: {
          accounting: {
            customerId: "customer-1",
            customerName: "Maya Smith",
            availableCredit,
            ledger: []
          }
        }
      });
      return;
    }
    if (pathname === "/api/v1/customers/customer-1/credit/allocate-oldest") {
      availableCredit -= 100;
      await route.fulfill({ json: { success: true } });
      return;
    }
    await route.fulfill({ status: 404, json: { message: `Unexpected request: ${pathname}` } });
  });

  await page.goto("/customers");
  await page.getByRole("row", { name: /Maya Smith/ }).click();
  await expect(page.getByRole("heading", { name: "Maya Smith" })).toBeVisible();
  await expect(page.getByText(/1,000/)).toBeVisible();

  await page.getByRole("spinbutton", { name: /oldest-first amount/i }).fill("100");
  await page.getByRole("button", { name: "Allocate oldest first" }).click();

  await expect(page.getByText(/available customer credit allocated/i)).toBeVisible();
  await expect(page.getByText(/900/)).toBeVisible();
});

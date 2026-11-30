import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { apiRequest } from "../api.js";
import CustomersPage from "./CustomersPage.jsx";

vi.mock("../api.js", () => ({ apiRequest: vi.fn() }));

function renderCustomersPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <CustomersPage />
    </QueryClientProvider>
  );
}

describe("CustomersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("crypto", { randomUUID: () => "allocation-key" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("queries customer accounting by invoice and refreshes it after allocation", async () => {
    const user = userEvent.setup();
    let availableCredit = 1000;
    apiRequest.mockImplementation(async (path) => {
      if (path === "/api/invoices?limit=200") {
        return {
          invoices: [{
            id: "invoice-1",
            customer_name: "Maya Smith",
            customer_phone: "0712345678",
            created_at: "2026-11-30T08:00:00Z"
          }]
        };
      }
      if (path === "/api/invoices/invoice-1") {
        return {
          invoice: {
            id: "invoice-1",
            invoice_number: "INV-001",
            customer: { id: "customer-1" },
            accounting: { outstandingAmount: 400 }
          }
        };
      }
      if (path === "/api/customers/customer-1/accounting") {
        return {
          accounting: {
            customerId: "customer-1",
            customerName: "Maya Smith",
            availableCredit,
            ledger: []
          }
        };
      }
      if (path === "/api/customers/customer-1/credit/allocate-oldest") {
        availableCredit -= 100;
        return { success: true };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });

    renderCustomersPage();

    await user.click(await screen.findByRole("row", { name: /Maya Smith/ }));
    expect(await screen.findByRole("heading", { name: "Maya Smith" })).toBeVisible();
    expect(await screen.findByText(/1,000/)).toBeVisible();

    await user.type(screen.getByRole("spinbutton", { name: /oldest-first amount/i }), "100");
    await user.click(screen.getByRole("button", { name: "Allocate oldest first" }));

    expect(await screen.findByText(/available customer credit allocated/i)).toBeVisible();
    expect(await screen.findByText(/900/)).toBeVisible();
    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        "/api/customers/customer-1/credit/allocate-oldest",
        {
          method: "POST",
          headers: { "Idempotency-Key": "allocation-key" },
          body: JSON.stringify({ amount: 100 })
        }
      );
      expect(apiRequest.mock.calls.filter(([path]) => path === "/api/customers/customer-1/accounting")).toHaveLength(2);
    });
  });
});

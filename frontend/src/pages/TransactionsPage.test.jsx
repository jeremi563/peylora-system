import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { apiRequest, downloadReport } from "../api.js";
import TransactionsPage from "./TransactionsPage.jsx";

vi.mock("../api.js", () => ({
  apiRequest: vi.fn(),
  downloadReport: vi.fn()
}));

function renderTransactionsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <TransactionsPage />
    </QueryClientProvider>
  );
}

describe("TransactionsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequest.mockImplementation(async (path) => {
      if (path.startsWith("/api/transactions?")) {
        return { transactions: [], pagination: { page: 1, pages: 1, total: 0 } };
      }
      const params = new URLSearchParams(path.split("?")[1]);
      const page = Number(params.get("page") || 1);
      const status = params.get("status") || "ALL";
      const search = params.get("search") || "NONE";
      return {
        payments: [{
          id: `${page}-${status}-${search}`,
          reference: `REQ-${page}-${status}-${search}`,
          phone_number: "0712345678",
          amount: 100,
          status: status === "ALL" ? "PENDING" : status,
          created_at: "2026-11-30T08:00:00Z"
        }],
        pagination: { page, pages: 2, total: 30 }
      };
    });
    downloadReport.mockResolvedValue(undefined);
  });

  it("keeps unavailable Provider Transactions separate from the Payment Request workflow", async () => {
    const user = userEvent.setup();
    apiRequest.mockRejectedValueOnce(new Error("Request failed (404)"));
    renderTransactionsPage();

    expect(screen.getByRole("button", { name: "Provider Transactions" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("heading", { name: "Provider Transaction history unavailable" })).toBeVisible();
    expect(screen.getByText(/Payment Requests are a separate record type and are not shown here/)).toBeVisible();
    expect(apiRequest).toHaveBeenCalledWith("/api/transactions?page=1&limit=25");
    expect(apiRequest).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Payment Requests" }));
    expect(screen.getByRole("button", { name: "Payment Requests" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("REQ-1-ALL-NONE")).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "Payment Request" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeVisible();

    await user.type(screen.getByPlaceholderText("Search reference, phone or receipt"), "INV-002");
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("REQ-1-ALL-INV-002")).toBeVisible();

    await user.selectOptions(screen.getByLabelText("Status"), "FAILED");
    expect(await screen.findByText("REQ-1-FAILED-INV-002")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("REQ-2-FAILED-INV-002")).toBeVisible();
    expect(apiRequest).toHaveBeenLastCalledWith(
      "/api/payments?page=2&limit=25&status=FAILED&search=INV-002"
    );

    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(await screen.findByText("Transactions exported successfully")).toBeVisible();
    await waitFor(() => {
      expect(downloadReport).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/analytics\/reports\/transactions\?.*format=csv/),
        expect.stringMatching(/^transactions-.*\.csv$/)
      );
    });
  });

  it("passes provider outcome, verification, date, reference search and pagination filters to its collection query", async () => {
    const user = userEvent.setup();
    apiRequest.mockImplementation(async (path) => {
      const params = new URLSearchParams(path.split("?")[1]);
      const page = Number(params.get("page") || 1);
      return {
        transactions: [{
          id: `provider-${page}`,
          providerReference: `PR-${page}`,
          receipt: "RCP-908",
          receivedAmount: 125,
          providerOutcome: "SUCCESS",
          transactionDate: "2026-11-29T10:00:00Z",
          verificationStatus: "UNVERIFIED",
          unverifiedCallbackFields: ["providerReference", "providerOutcome", "receipt", "transactionDate"]
        }, {
          id: `provider-unverified-amount-${page}`,
          providerReference: `PR-U-${page}`,
          receipt: "RCP-909",
          receivedAmount: 85,
          providerOutcome: "FAILED",
          transactionDate: "2026-11-28T10:00:00Z",
          verificationStatus: "MATCH",
          unverifiedCallbackFields: ["receivedAmount"]
        }],
        pagination: { page, pages: 2, total: 30 }
      };
    });
    renderTransactionsPage();

    expect(await screen.findByText("PR-1")).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "Amount received" })).toBeVisible();
    expect(screen.getAllByText("Unverified callback-reported")).toHaveLength(5);
    const callbackReportedRow = screen.getByRole("row", { name: /PR-1/ });
    expect(within(callbackReportedRow).getAllByText("Unverified callback-reported")).toHaveLength(4);
    expect(within(callbackReportedRow).getByRole("cell", { name: /Ksh/ })).not.toHaveTextContent("Unverified callback-reported");
    const unverifiedAmountRow = screen.getByRole("row", { name: /PR-U-1/ });
    expect(within(unverifiedAmountRow).getByRole("cell", { name: /Ksh/ })).toHaveTextContent("Unverified callback-reported");
    expect([...screen.getByLabelText("Provider outcome").options].map((option) => option.value))
      .toEqual(["", "SUCCESS", "FAILED", "CANCELLED"]);
    expect([...screen.getByLabelText("Verification status").options].map((option) => option.value))
      .toEqual(["", "MATCH", "MISMATCH", "NO_CALLBACK", "UNVERIFIED"]);
    await user.type(screen.getByRole("textbox", { name: "Search provider reference or receipt" }), "PR-9");
    await user.selectOptions(screen.getByLabelText("Provider outcome"), "SUCCESS");
    await user.selectOptions(screen.getByLabelText("Verification status"), "MISMATCH");
    await user.type(screen.getByLabelText("From date"), "2026-11-01");
    await user.type(screen.getByLabelText("To date"), "2026-11-30");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(await screen.findByText("PR-1")).toBeVisible();
    expect(apiRequest).toHaveBeenLastCalledWith(
      "/api/transactions?page=1&limit=25&search=PR-9&providerOutcome=SUCCESS&verificationStatus=MISMATCH&from=2026-11-01&to=2026-11-30"
    );

    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("PR-2")).toBeVisible();
    expect(apiRequest).toHaveBeenLastCalledWith(
      "/api/transactions?page=2&limit=25&search=PR-9&providerOutcome=SUCCESS&verificationStatus=MISMATCH&from=2026-11-01&to=2026-11-30"
    );
    expect(apiRequest.mock.calls.some(([path]) => path.startsWith("/api/payments?"))).toBe(false);
  });
});

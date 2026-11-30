import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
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

  it("applies search and status filters to paginated shared payment queries", async () => {
    const user = userEvent.setup();
    renderTransactionsPage();

    expect(await screen.findByText("REQ-1-ALL-NONE")).toBeVisible();
    expect(screen.getByText("Page 1 of 2")).toBeVisible();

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

  it("retries a failed payment list query", async () => {
    const user = userEvent.setup();
    apiRequest.mockRejectedValueOnce(new Error("Service temporarily unavailable"));
    renderTransactionsPage();

    expect(await screen.findByRole("button", { name: "Try again" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("REQ-1-ALL-NONE")).toBeVisible();
    expect(apiRequest).toHaveBeenCalledTimes(2);
  });
});

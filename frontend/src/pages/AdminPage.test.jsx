import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { apiRequest } from "../api.js";
import { useAuth } from "../state/auth.jsx";
import AdminPage from "./AdminPage.jsx";

vi.mock("../api.js", () => ({ apiRequest: vi.fn() }));
vi.mock("../state/auth.jsx", () => ({ useAuth: vi.fn() }));

const openException = {
  id: "exception-1",
  merchantId: "merchant-1",
  merchantName: "Acme Stores",
  type: "AMOUNT_MISMATCH",
  status: "OPEN",
  details: "Settlement total differs from provider-reported amount.",
  evidenceDetails: "Settlement statement lists KES 4,000.",
  conflictDetails: "Provider transaction total is KES 3,900.",
  createdAt: "2026-11-29T10:00:00Z",
  resolutionHistory: []
};

const exceptionQueuePath = "/api/admin/settlement-exceptions?status=OPEN&page=1&limit=10";

function renderAdminPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AdminPage />
    </QueryClientProvider>
  );
}

describe("AdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not fetch administrative data for non-admin users", () => {
    useAuth.mockReturnValue({ user: { role: "MERCHANT" } });

    renderAdminPage();

    expect(screen.getByRole("heading", { name: "Access restricted" })).toBeVisible();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("refreshes webhook, audit and operations data after an audited retry", async () => {
    const user = userEvent.setup();
    let webhookStatus = "FAILED";
    apiRequest.mockImplementation(async (path) => {
      if (path === "/api/admin/webhook-events?limit=10") {
        return {
          events: [{
            id: "event-1",
            source: "M-Pesa",
            event_type: "callback",
            status: webhookStatus,
            retry_count: 1,
            created_at: "2026-11-30T08:00:00Z"
          }]
        };
      }
      if (path === "/api/admin/audit-logs?limit=10") {
        return { auditLogs: [{ id: "audit-1", action: "Callback received" }] };
      }
      if (path === "/api/admin/operations") {
        return { operations: { pendingCallbacks: 2 } };
      }
      if (path === exceptionQueuePath) {
        return { exceptions: [], pagination: { page: 1, pages: 1, total: 0 } };
      }
      if (path === "/api/admin/webhook-events/event-1/retry") {
        webhookStatus = "PROCESSED";
        return { event: { id: "event-1", status: webhookStatus } };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });

    renderAdminPage();

    expect(await screen.findByText("callback")).toBeVisible();
    expect(await screen.findByText("Callback received")).toBeVisible();
    expect(await screen.findByText("2")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await user.type(screen.getByRole("textbox", { name: "Reason" }), "Verified event");
    await user.type(screen.getByRole("textbox", { name: "Supporting evidence" }), "Provider response checked");
    await user.click(screen.getByRole("button", { name: "Retry webhook" }));

    expect(await screen.findByText("PROCESSED")).toBeVisible();
    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        "/api/admin/webhook-events/event-1/retry",
        {
          method: "POST",
          body: JSON.stringify({
            reason: "Verified event",
            supportingEvidence: "Provider response checked"
          })
        }
      );
      expect(apiRequest.mock.calls.filter(([path]) => path === "/api/admin/webhook-events?limit=10")).toHaveLength(2);
      expect(apiRequest.mock.calls.filter(([path]) => path === "/api/admin/audit-logs?limit=10")).toHaveLength(2);
      expect(apiRequest.mock.calls.filter(([path]) => path === "/api/admin/operations")).toHaveLength(2);
    });
  });

  it("uses the provisional admin-wide DTO and defaults to the open exception queue", async () => {
    apiRequest.mockImplementation(async (path) => {
      if (path === exceptionQueuePath) {
        // Provisional GET DTO: { exceptions: [{ id, merchantId, merchantName, type, status,
        // details, evidenceDetails, conflictDetails, createdAt, resolutionHistory }], pagination }.
        return {
          exceptions: [{
            ...openException,
            resolutionHistory: [{
              id: "decision-1",
              resolution: "DISMISSED",
              reason: "Confirmed to be a false positive.",
              supportingEvidence: "Provider report reference PR-82.",
              actorName: "Casey Operator",
              createdAt: "2026-11-29T12:15:00Z"
            }]
          }],
          pagination: { page: 1, pages: 2, total: 11 }
        };
      }
      if (path === "/api/admin/webhook-events?limit=10") return { events: [] };
      if (path === "/api/admin/audit-logs?limit=10") return { auditLogs: [] };
      if (path === "/api/admin/operations") return { operations: {} };
      throw new Error(`Unexpected API request: ${path}`);
    });
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });

    renderAdminPage();

    expect(await screen.findByText("Acme Stores")).toBeVisible();
    expect(screen.getByText("Settlement statement lists KES 4,000.")).toBeVisible();
    expect(screen.getByText("Provider transaction total is KES 3,900.")).toBeVisible();
    expect(screen.getByText("Casey Operator")).toBeVisible();
    expect(screen.getByText("Confirmed to be a false positive.")).toBeVisible();
    expect(apiRequest).toHaveBeenCalledWith(exceptionQueuePath);

    await userEvent.setup().selectOptions(screen.getByRole("combobox", { name: "Exception status" }), "DISMISSED");
    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith(
        "/api/admin/settlement-exceptions?status=DISMISSED&page=1&limit=10"
      );
    });
  });

  it.each(["RESOLVED", "DISMISSED"])("records a %s decision with reason and supporting evidence", async (decision) => {
    const user = userEvent.setup();
    const submitted = [];
    apiRequest.mockImplementation(async (path, options) => {
      if (path === exceptionQueuePath) {
        return { exceptions: [openException], pagination: { page: 1, pages: 1, total: 1 } };
      }
      if (path === "/api/admin/webhook-events?limit=10") return { events: [] };
      if (path === "/api/admin/audit-logs?limit=10") return { auditLogs: [] };
      if (path === "/api/admin/operations") return { operations: {} };
      if (path === "/api/admin/settlement-exceptions/exception-1/resolve") {
        submitted.push(JSON.parse(options.body));
        return { exception: { ...openException, status: decision } };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });

    renderAdminPage();
    await user.click(await screen.findByRole("button", { name: "Record decision" }));
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Decision" }), decision);
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), "Evidence confirms discrepancy");
    await user.type(within(dialog).getByRole("textbox", { name: /Supporting evidence/ }), "Provider statement ref PS-902");
    await user.click(within(dialog).getByRole("button", { name: "Record decision" }));

    await waitFor(() => {
      expect(submitted).toEqual([{
        merchantId: "merchant-1",
        resolution: decision,
        reason: "Evidence confirms discrepancy",
        supportingEvidence: "Provider statement ref PS-902"
      }]);
    });
    expect(apiRequest.mock.calls.some(([path]) => /\/api\/(payments|transactions|allocations|customer-credit)/i.test(path))).toBe(false);
  });

  it("does not submit a decision without a valid reason and evidence", async () => {
    const user = userEvent.setup();
    apiRequest.mockImplementation(async (path) => {
      if (path === exceptionQueuePath) return { exceptions: [openException] };
      if (path === "/api/admin/webhook-events?limit=10") return { events: [] };
      if (path === "/api/admin/audit-logs?limit=10") return { auditLogs: [] };
      if (path === "/api/admin/operations") return { operations: {} };
      throw new Error(`Unexpected API request: ${path}`);
    });
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });

    renderAdminPage();
    await user.click(await screen.findByRole("button", { name: "Record decision" }));
    const dialog = screen.getByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: "Record decision" });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), "Short");
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), " reason");
    expect(submit).toBeDisabled();
    expect(apiRequest.mock.calls.some(([path]) => path.endsWith("/resolve"))).toBe(false);
  });

  it("keeps earlier decisions visible when a later decision supersedes them", async () => {
    const user = userEvent.setup();
    const history = [];
    apiRequest.mockImplementation(async (path, options) => {
      if (path === exceptionQueuePath) {
        return {
          exceptions: [{ ...openException, status: history.at(-1)?.resolution || "OPEN", resolutionHistory: history }],
          pagination: { page: 1, pages: 1, total: 1 }
        };
      }
      if (path === "/api/admin/webhook-events?limit=10") return { events: [] };
      if (path === "/api/admin/audit-logs?limit=10") return { auditLogs: [] };
      if (path === "/api/admin/operations") return { operations: {} };
      if (path === "/api/admin/settlement-exceptions/exception-1/resolve") {
        const decision = JSON.parse(options.body);
        history.push({
          id: `decision-${history.length + 1}`,
          ...decision,
          actorName: `Operator ${history.length + 1}`,
          createdAt: `2026-11-${29 + history.length}T12:00:00Z`
        });
        return { exception: { ...openException, status: decision.resolution } };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });

    renderAdminPage();
    await user.click(await screen.findByRole("button", { name: "Record decision" }));
    let dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), "First decision assessed");
    await user.type(within(dialog).getByRole("textbox", { name: /Supporting evidence/ }), "First evidence ref");
    await user.click(within(dialog).getByRole("button", { name: "Record decision" }));
    expect(await screen.findByText("First decision assessed")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Record superseding decision" }));
    dialog = screen.getByRole("dialog");
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Decision" }), "DISMISSED");
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), "Second decision supersedes first");
    await user.type(within(dialog).getByRole("textbox", { name: /Supporting evidence/ }), "Second evidence ref");
    await user.click(within(dialog).getByRole("button", { name: "Record decision" }));

    expect(await screen.findByText("First decision assessed")).toBeVisible();
    expect(screen.getByText("Second decision supersedes first")).toBeVisible();
    expect(screen.getByText("Operator 1")).toBeVisible();
    expect(screen.getByText("Operator 2")).toBeVisible();
    expect(history).toHaveLength(2);
  });

  it("shows a clear unavailable state instead of using a merchant-only exception route", async () => {
    apiRequest.mockImplementation(async (path) => {
      if (path === exceptionQueuePath) throw new Error("Request failed (404)");
      if (path === "/api/admin/webhook-events?limit=10") return { events: [] };
      if (path === "/api/admin/audit-logs?limit=10") return { auditLogs: [] };
      if (path === "/api/admin/operations") return { operations: {} };
      throw new Error(`Unexpected API request: ${path}`);
    });
    useAuth.mockReturnValue({ user: { role: "ADMIN" } });

    renderAdminPage();

    expect(await screen.findByRole("heading", { name: "Admin-wide exception queue unavailable" })).toBeVisible();
    expect(screen.getByText(/No merchant-only fallback is used/)).toBeVisible();
    expect(apiRequest.mock.calls.some(([path]) => path === "/api/settlement-matching/exceptions")).toBe(false);
  });
});

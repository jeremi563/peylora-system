import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { apiRequest } from "../api.js";
import { useAuth } from "../state/auth.jsx";
import AdminPage from "./AdminPage.jsx";

vi.mock("../api.js", () => ({ apiRequest: vi.fn() }));
vi.mock("../state/auth.jsx", () => ({ useAuth: vi.fn() }));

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
});

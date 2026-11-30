import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import AppShell from "./AppShell.jsx";

vi.mock("../api.js", () => ({
  apiRequest: vi.fn(async (path) => path === "/health"
    ? { status: "ok" }
    : { notifications: [], unreadCount: 0 })
}));

vi.mock("../state/auth.jsx", () => ({
  useAuth: () => ({ user: { name: "Maya Merchant", role: "MERCHANT" }, logout: vi.fn() })
}));

beforeEach(() => {
  vi.stubGlobal("innerWidth", 390);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AppShell mobile navigation", () => {
  it("traps focus in the open navigation drawer and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>
    );

    const menuButton = screen.getByRole("button", { name: "Open menu" });
    await user.click(menuButton);

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    const closeButton = screen.getByRole("button", { name: "Close menu" });
    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("main").closest(".main-column")).toHaveAttribute("inert");
    expect(closeButton).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveFocus();
  });
});

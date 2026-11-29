import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import LandingPage from "./LandingPage.jsx";

describe("LandingPage", () => {
  it("explains the provider, settlement and bank evidence boundaries", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: /collect payments/i })).toBeInTheDocument();
    expect(screen.getByText(/provider confirmation is not settlement/i)).toBeInTheDocument();
    expect(screen.getByText(/settlement evidence remains merchant-scoped/i)).toBeInTheDocument();
  });
});

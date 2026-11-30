import { test, expect } from "@playwright/test";

test("homepage is branded and has no mobile horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/home");

  await expect(page).toHaveTitle(/Peylora/);
  await expect(page.getByRole("heading", { name: /collect payments/i })).toBeVisible();
  await expect(page.getByText(/provider confirmation is not settlement/i)).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
});

test("login navigation renders without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
});

test("registration page stays usable across narrow and desktop viewports", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/register");

  await expect(page.getByRole("heading", { name: "Create your account", level: 2 })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Full name" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /business name/i })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /m-pesa phone/i })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email address" })).toBeVisible();

  for (const width of [320, 375, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
  }
});

test("authentication animations respect reduced-motion preferences", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");

  const animationDurationMs = await page.locator(".auth-card").evaluate((element) => {
    const duration = getComputedStyle(element).animationDuration.split(",")[0];
    return duration.endsWith("ms") ? Number.parseFloat(duration) : Number.parseFloat(duration) * 1000;
  });
  expect(animationDurationMs).toBeLessThan(1);
});

test("root URL loads the public homepage without authentication", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { name: /collect payments/i })).toBeVisible();
});

test("workspace navigation is keyboard accessible on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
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
    const body = pathname === "/health"
      ? { status: "healthy" }
      : pathname === "/api/v1/notifications"
        ? { notifications: [], unreadCount: 0 }
        : pathname === "/api/v1/merchants/test-merchant"
          ? { merchant: { business_name: "Test Merchant" } }
          : {};
    await route.fulfill({ json: body });
  });

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  const visualStyles = await page.locator(".settings-section").first().evaluate((element) => ({
    brand: getComputedStyle(document.documentElement).getPropertyValue("--brand").trim(),
    surfaceFilter: getComputedStyle(element).backdropFilter
  }));
  expect(visualStyles.brand).toBe("#545c2e");
  expect(visualStyles.surfaceFilter).toContain("blur");

  const menuButton = page.getByRole("button", { name: "Open menu" });
  const overviewLink = page.getByRole("link", { name: "Overview" });
  await expect(overviewLink).toBeHidden();
  await menuButton.click();

  const drawer = page.getByRole("dialog", { name: "Main navigation" });
  await expect(drawer).toBeVisible();
  await expect(overviewLink).toBeVisible();
  await expect(page.locator(".main-column")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");

  await expect(drawer).toHaveCount(0);
  await expect(overviewLink).toBeHidden();
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await expect(page.getByRole("dialog", { name: "Main navigation" })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect(page.getByRole("dialog", { name: "Main navigation" })).toHaveCount(0);
  await expect(page.locator(".main-column")).not.toHaveAttribute("inert");
  await expect(overviewLink).toBeFocused();

  for (const width of [320, 375, 390, 768, 900, 901, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    if (width <= 900) {
      await expect(menuButton).toBeVisible();
      await expect(overviewLink).toBeHidden();
    } else {
      await expect(menuButton).toBeHidden();
      await expect(overviewLink).toBeVisible();
    }

    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
  }
});

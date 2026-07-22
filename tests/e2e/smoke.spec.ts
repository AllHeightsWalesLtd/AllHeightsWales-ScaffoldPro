import { test, expect } from "@playwright/test";

/**
 * Primary-workflow smoke test (Phase 1 scope): a seeded user can sign in and
 * lands on a dashboard scoped to their tenant and role. This is the seed the
 * full end-to-end workflow test grows from in later phases.
 */

test("owner can sign in and see their tenant-scoped dashboard", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "ScaffoldOS" }),
  ).toBeVisible();

  await page.getByLabel("Email").fill("owner@allheightswales.co.uk");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL("**/dashboard");

  // Tenant and role are shown — proving the session resolved to the right
  // company and permissions. The role appears as a badge (span).
  await expect(page.getByText("All Heights Wales Ltd")).toBeVisible();
  await expect(
    page.locator("span").filter({ hasText: "Company Owner" }),
  ).toBeVisible();
  await expect(page.getByText("Active team members")).toBeVisible();
});

test("invalid credentials are rejected", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@allheightswales.co.uk");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByTestId("login-error")).toContainText(
    "Invalid email or password",
  );
});

test("unauthenticated visit to dashboard redirects to login", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.waitForURL("**/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

import { test, expect } from "@playwright/test";

type Page = import("@playwright/test").Page;

/**
 * Phase 5 logistics workflow through the UI:
 *   Job → add stock material → schedule (auto-reserve) → create load sheet →
 *   mark loaded → process return → live ops dashboard.
 */

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@allheightswales.co.uk");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

async function createAcceptedJob(page: Page) {
  await page.goto("/leads/new");
  await page.getByLabel("Enquiry title").fill(`Logi E2E ${Date.now()}`);
  await page.getByRole("button", { name: "Create lead" }).click();
  await page.waitForURL(/\/leads\/[a-z0-9]+$/i);
  await page.getByRole("button", { name: "Convert to customer" }).click();
  await page.waitForURL(/\/customers\/[a-z0-9]+$/i);
  await page.getByRole("link", { name: "New estimate" }).click();
  await page.waitForURL(/\/estimates\/new/);
  await page.getByRole("button", { name: "Save estimate" }).click();
  await page.waitForURL(/\/estimates\/[a-z0-9]+$/i);
  await page.getByRole("button", { name: "Create quote" }).click();
  await page.waitForURL(/\/quotes\/[a-z0-9]+$/i);
  await page.getByRole("button", { name: "Mark as sent" }).click();
  const publicUrl = await page.locator("input[readonly]").first().inputValue();
  await page.goto(publicUrl);
  await page.getByLabel("Your full name").fill("Logi Signer");
  const canvas = page.getByTestId("signature-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const b = await canvas.boundingBox();
  await page.mouse.move(b!.x + 30, b!.y + 20);
  await page.mouse.down();
  await page.mouse.move(b!.x + 120, b!.y + 60, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Accept quote" }).click();
  await expect(page.getByText("has been accepted", { exact: false })).toBeVisible();
}

test("add stock → reserve on schedule → load sheet → load → return", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await createAcceptedJob(page);

  await page.goto("/jobs");
  await page.getByRole("link", { name: /JOB-\d{4}/ }).first().click();
  await page.waitForURL(/\/jobs\/[a-z0-9]+$/i);

  // Add a stock material line (seeded "Standard 3.0m"). Scope to the AddStock
  // form — a free-text materials form on the same page also has name=quantity.
  const stockForm = page.locator('form:has(select[name="stockItemId"])');
  const stockVal = await stockForm
    .locator('select[name="stockItemId"] option', { hasText: "Standard 3.0m" })
    .first()
    .getAttribute("value");
  await stockForm.locator('select[name="stockItemId"]').selectOption(stockVal!);
  await stockForm.locator('input[name="quantity"]').fill("40");
  await stockForm.getByRole("button", { name: "Add material" }).click();
  await expect(page.getByText("0/40 reserved")).toBeVisible();

  // Schedule → auto-reserve.
  await page.locator('select[name="supervisorEmployeeId"]').selectOption({ label: "Sam Supervisor" });
  await page.getByRole("button", { name: "Schedule job" }).click();
  await expect(page.getByText("40/40 reserved")).toBeVisible();

  // Create load sheet from reserved materials.
  await page.getByRole("button", { name: "Create load sheet" }).click();
  await page.waitForURL(/\/loadsheets\/[a-z0-9]+$/i);

  // Mark loaded, then process the return.
  await page.getByRole("button", { name: "Mark as loaded" }).click();
  await expect(page.getByText("On site", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Process return" }).click();
  await expect(page.getByText("Returned", { exact: false }).first()).toBeVisible();

  // Dashboards render.
  await page.goto("/operations");
  await expect(page.getByText("Jobs running")).toBeVisible();
  await page.goto("/yard");
  await expect(page.getByText("Digital yard")).toBeVisible();
});

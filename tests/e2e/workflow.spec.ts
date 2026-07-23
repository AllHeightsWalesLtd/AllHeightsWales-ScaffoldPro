import { test, expect } from "@playwright/test";

/**
 * Full commercial workflow through the UI:
 *   login → new lead → convert to customer → estimate → quote → send →
 *   public acceptance with signature → job created.
 */

async function login(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@allheightswales.co.uk");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test("lead → customer → estimate → quote → acceptance → job", async ({ page }) => {
  test.setTimeout(60_000);
  await login(page);

  // 1. New lead
  await page.goto("/leads/new");
  const title = `E2E scaffold ${Date.now()}`;
  await page.getByLabel("Enquiry title").fill(title);
  await page.getByLabel("Contact name").fill("E2E Contact");
  await page.getByLabel("Contact email").fill("e2e@example.com");
  await page.getByRole("button", { name: "Create lead" }).click();
  await page.waitForURL(/\/leads\/[a-z0-9]+$/i);

  // 2. Convert to customer
  await page.getByRole("button", { name: "Convert to customer" }).click();
  await page.waitForURL(/\/customers\/[a-z0-9]+$/i);
  const customerUrl = page.url();

  // 3. New estimate (customer prefilled via link)
  await page.getByRole("link", { name: "New estimate" }).click();
  await page.waitForURL(/\/estimates\/new/);
  // Default dimensions already produce a price; wait for the breakdown.
  await expect(page.getByText("Save estimate")).toBeVisible();
  await page.getByRole("button", { name: "Save estimate" }).click();
  await page.waitForURL(/\/estimates\/[a-z0-9]+$/i);

  // 4. Create quote from the estimate
  await expect(page.getByRole("heading", { name: "Raise a quote" })).toBeVisible();
  await page.getByRole("button", { name: "Create quote" }).click();
  await page.waitForURL(/\/quotes\/[a-z0-9]+$/i);

  // 5. Mark as sent, then grab the public acceptance link
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByText("Viewed")).toBeVisible(); // status/label present
  const publicUrl = await page.locator("input[readonly]").first().inputValue();
  expect(publicUrl).toContain("/quote/");

  // 6. Open the public quote and accept with a signature
  await page.goto(publicUrl);
  await expect(page.getByText("Accept this quote")).toBeVisible();
  await page.getByLabel("Your full name").fill("E2E Signer");

  const canvas = page.getByTestId("signature-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("signature canvas not found");
  await page.mouse.move(box.x + 30, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 90, { steps: 8 });
  await page.mouse.move(box.x + 220, box.y + 40, { steps: 8 });
  await page.mouse.up();

  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Accept quote" }).click();

  // 7. Acceptance is confirmed and recorded against the signer.
  await expect(page.getByText("has been accepted", { exact: false })).toBeVisible();
  await expect(page.getByText("Accepted by E2E Signer", { exact: false })).toBeVisible();

  // 8. Back office: a job was created automatically and links to the customer.
  await page.goto("/jobs");
  await expect(page.getByText(/JOB-\d{4}/).first()).toBeVisible();
  await page.goto(customerUrl);
  await expect(page.getByText("Accepted", { exact: false }).first()).toBeVisible();
});

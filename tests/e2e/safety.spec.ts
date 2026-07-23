import { test, expect } from "@playwright/test";

type Page = import("@playwright/test").Page;

/**
 * Phase 4 safety workflow through the UI:
 *   Job → RAMS generate → approve → worker signs → toolbox talk signed →
 *   handover → digital twin + QR → complete inspection (next auto-scheduled) →
 *   raise defect (non-compliant) → close defect (compliant).
 */

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@allheightswales.co.uk");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

async function sign(page: Page, testId: string) {
  const c = page.getByTestId(testId);
  await c.scrollIntoViewIfNeeded();
  const b = await c.boundingBox();
  if (!b) throw new Error(`no canvas ${testId}`);
  await page.mouse.move(b.x + 30, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 120, b.y + 60, { steps: 6 });
  await page.mouse.up();
}

async function createAcceptedJob(page: Page): Promise<void> {
  await page.goto("/leads/new");
  await page.getByLabel("Enquiry title").fill(`Safety E2E ${Date.now()}`);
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
  await page.getByLabel("Your full name").fill("Safety Signer");
  await sign(page, "signature-canvas");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Accept quote" }).click();
  await expect(page.getByText("has been accepted", { exact: false })).toBeVisible();
}

test("RAMS → approve → sign → toolbox → handover → twin → inspection → defect → compliant", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);

  // Use the seeded worker (safety flow has no attendance, so no state clash).
  const workerName = "Scott Scaffolder";
  await createAcceptedJob(page);

  // Open the job and schedule + allocate crew.
  await page.goto("/jobs");
  await page.getByRole("link", { name: /JOB-\d{4}/ }).first().click();
  await page.waitForURL(/\/jobs\/[a-z0-9]+$/i);
  const jobUrl = page.url();
  await page.locator('select[name="supervisorEmployeeId"]').selectOption({ label: "Sam Supervisor" });
  await page.getByRole("button", { name: "Schedule job" }).click();
  await page.locator("label", { hasText: workerName }).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Allocate selected" }).click();
  await expect(page.getByText(workerName).first()).toBeVisible();

  // Generate RAMS, then open it.
  await page.getByRole("button", { name: "Generate RAMS" }).click();
  await page.getByRole("link", { name: /RAMS-\d{4}/ }).first().click();
  await page.waitForURL(/\/rams\/[a-z0-9]+$/i);

  // Submit → approve (signed) → worker acknowledges (signed).
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await page.getByLabel("Approver name").fill("Sam Supervisor");
  await sign(page, "approve-signature");
  await page.getByRole("button", { name: "Approve RAMS" }).click();
  await expect(page.getByText("Approved").first()).toBeVisible();

  await page.locator('select[name="employeeId"]').selectOption({ label: workerName });
  await page.getByLabel("Full name (as signed)").fill(workerName);
  await sign(page, "sign-signature");
  await page.getByRole("button", { name: "Sign RAMS" }).click();
  await expect(page.getByText("Signature recorded.")).toBeVisible();

  // Toolbox talk: create then sign.
  await page.goto(jobUrl);
  await page.locator('input[name="title"]').fill("Working at height");
  await page.locator('textarea[name="content"]').fill("Harness on unguarded lifts. Keep exclusion zone clear.");
  await page.getByRole("button", { name: "Deliver talk" }).click();
  await page.getByRole("link", { name: "Working at height" }).click();
  await page.waitForURL(/\/briefings\/[a-z0-9]+$/i);
  await page.locator('input[name="signerName"]').fill(workerName);
  await sign(page, "briefing-signature");
  await page.getByRole("button", { name: "Sign", exact: true }).click();
  await expect(page.getByText("Signed.", { exact: true })).toBeVisible();

  // Complete handover → digital twin.
  await page.goto(jobUrl);
  await page.getByRole("link", { name: "Complete handover" }).click();
  await page.waitForURL(/\/handover$/);
  await sign(page, "handover-signature");
  await page.getByRole("button", { name: /Complete handover/ }).click();
  await page.waitForURL(/\/scaffolds\/[a-z0-9]+$/i);
  const scaffoldUrl = page.url();

  // Digital twin shows a QR and is compliant.
  await expect(page.locator("svg").first()).toBeVisible();
  await expect(page.getByText("Compliant").first()).toBeVisible();

  // Complete the initial inspection → next 7-day auto-scheduled.
  await page.getByRole("link", { name: /INS-\d{4}/ }).first().click();
  await page.waitForURL(/\/inspections\/[a-z0-9]+$/i);
  await page.locator('input[name="signerName"]').fill("Sam Supervisor");
  await sign(page, "inspection-signature");
  await page.getByRole("button", { name: "Complete inspection" }).click();
  await page.waitForURL(/\/scaffolds\/[a-z0-9]+$/i);
  await expect(page.getByText("Seven day", { exact: false }).first()).toBeVisible();

  // Raise a major defect → non-compliant.
  await page.locator('textarea[name="description"]').fill("Missing toe board at lift 3");
  await page.locator('select[name="severity"]').selectOption("MAJOR");
  await page.getByRole("button", { name: "Raise defect" }).click();
  await expect(page.getByText("Action required").first()).toBeVisible();

  // Close the defect → compliant again (page revalidates in place).
  await page.locator('input[name="resolution"]').first().fill("Toe board fitted and checked");
  await page.getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByText("Compliant").first()).toBeVisible({ timeout: 15_000 });
  await page.goto(scaffoldUrl);
  await expect(page.getByText("Compliant").first()).toBeVisible();
});

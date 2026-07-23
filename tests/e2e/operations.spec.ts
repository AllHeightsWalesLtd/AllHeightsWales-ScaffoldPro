import { test, expect } from "@playwright/test";

/**
 * Phase 3 operations workflow through the UI:
 *   Job → Scheduled → Crew Allocated → Vehicle Allocated → Worker Clocks In →
 *   Progress Updated → Job Completed.
 *
 * Starts from an accepted quote (drives the commercial flow quickly), then runs
 * the operations steps on the live job dashboard using the seeded workforce.
 */

type Page = import("@playwright/test").Page;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("owner@allheightswales.co.uk");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

async function createAcceptedJob(page: Page): Promise<void> {
  await page.goto("/leads/new");
  await page.getByLabel("Enquiry title").fill(`Ops E2E ${Date.now()}`);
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
  await page.getByLabel("Your full name").fill("Ops Signer");
  const canvas = page.getByTestId("signature-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.move(box.x + 30, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 150, box.y + 90, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Accept quote" }).click();
  await expect(page.getByText("has been accepted", { exact: false })).toBeVisible();
}

test("schedule → crew → vehicle → clock in → progress → complete", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);

  // Create an isolated worker for this run so attendance state never collides
  // with other runs (a worker already clocked in elsewhere cannot re-clock in).
  const workerLast = `Worker${Date.now()}`;
  await page.goto("/workers/new");
  await page.getByLabel("First name").fill("E2E");
  await page.getByLabel("Last name").fill(workerLast);
  await page.getByLabel("Job role").fill("Scaffolder");
  await page.getByRole("button", { name: "Add worker" }).click();
  await page.waitForURL(/\/workers\/[a-z0-9]+$/i);

  await createAcceptedJob(page);

  // Open the newest job.
  await page.goto("/jobs");
  await page.getByRole("link", { name: /JOB-\d{4}/ }).first().click();
  await page.waitForURL(/\/jobs\/[a-z0-9]+$/i);
  await expect(page.getByText("Awaiting scheduling").first()).toBeVisible();

  // Schedule (defaults are pre-filled) with the seeded supervisor.
  await page.locator('select[name="supervisorEmployeeId"]').selectOption({ label: "Sam Supervisor" });
  await page.getByRole("button", { name: "Schedule job" }).click();
  await expect(page.getByText("Scheduled", { exact: false }).first()).toBeVisible();

  // Allocate our isolated crew member.
  await page.locator("label", { hasText: workerLast }).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Allocate selected" }).click();
  await expect(page.getByText(workerLast).first()).toBeVisible();

  // Allocate a vehicle.
  await page.locator('select[name="vehicleId"]').selectOption({ index: 1 });
  await page.getByRole("button", { name: "Allocate", exact: true }).click();
  await expect(page.getByText("AH21 WAL").first()).toBeVisible();

  // Clock the worker in, then out (end of shift — also leaves clean state).
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.getByText("Clocked In", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Clock out" }).click();
  await expect(page.getByText("Clocked Out", { exact: false }).first()).toBeVisible();

  // Update progress → in progress.
  await page.locator('input[name="percent"]').fill("50");
  await page.getByRole("button", { name: "Update progress" }).click();
  await expect(page.getByText("50%", { exact: true })).toBeVisible();

  // Complete the job.
  await page.getByRole("button", { name: "Mark completed" }).click();
  await expect(page.getByRole("heading", { name: /Job JOB-\d{4}/ })).toBeVisible();
  await expect(page.getByText("Completed", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
});

/**
 * Captures screenshots of the running ScaffoldOS demo across key modules and
 * roles, for the review walkthrough. Not part of the app or test suite.
 *
 * Usage: node scripts/capture-demo.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const EXEC = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const OUT = process.env.OUT_DIR || "/tmp/shots";
mkdirSync(OUT, { recursive: true });

const captured = [];

async function login(page, email) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard", { timeout: 20000 }).catch(() => {});
}

async function shot(page, path, name, title, { full = true } = {}) {
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 20000 });
    await page.waitForTimeout(400);
    const file = `${OUT}/${name}.png`;
    await page.screenshot({ path: file, fullPage: full });
    captured.push({ name, title, file });
    console.log("captured", name);
  } catch (e) {
    console.log("SKIP", name, e.message);
  }
}

async function firstLink(page, listPath, linkRe) {
  await page.goto(`${BASE}${listPath}`, { waitUntil: "networkidle" });
  const href = await page.getByRole("link", { name: linkRe }).first().getAttribute("href").catch(() => null);
  return href;
}

const browser = await chromium.launch({ executablePath: EXEC });

// ---- Desktop, owner ----
const ctx = await browser.newContext({ viewport: { width: 1360, height: 940 } });
const page = await ctx.newPage();

await shot(page, "/login", "01-login", "Login", { full: false });
await login(page, "owner@allheightswales.co.uk");
await shot(page, "/dashboard", "02-dashboard", "Owner dashboard");
await shot(page, "/operations", "03-operations", "Live operations dashboard");
await shot(page, "/leads", "04-leads", "Leads & sales pipeline");
await shot(page, "/customers", "05-customers", "Customers");
await shot(page, "/estimates", "06-estimates", "Estimates");
await shot(page, "/quotes", "07-quotes", "Quotes");
const quoteHref = await firstLink(page, "/quotes", /QUO-\d+/);
if (quoteHref) await shot(page, quoteHref, "08-quote-detail", "Quote detail & acceptance status");
await shot(page, "/jobs", "09-jobs", "Jobs");
const jobHref = (await firstLink(page, "/jobs", /JOB-0001/)) || (await firstLink(page, "/jobs", /JOB-\d+/));
if (jobHref) await shot(page, jobHref, "10-job-detail", "Live job dashboard (on-hire flagship)");
await shot(page, "/planning", "11-planning", "Planning board");
await shot(page, "/workers", "12-workers", "Workforce & qualifications");
await shot(page, "/attendance", "13-attendance", "Attendance & payroll");
await shot(page, "/scaffolds", "14-scaffolds", "Scaffold register");
const scafHref = (await firstLink(page, "/scaffolds", /SCF-0001/)) || (await firstLink(page, "/scaffolds", /SCF-\d+/));
let scaffoldPublicUrl = null;
if (scafHref) {
  await shot(page, scafHref, "15-scaffold-twin", "Scaffold digital twin + QR");
  // grab the public QR url shown on the page
  scaffoldPublicUrl = await page.locator("p", { hasText: "/scaffold/" }).first().textContent().catch(() => null);
}
await shot(page, "/compliance", "16-compliance", "Compliance dashboard");
await shot(page, "/yard", "17-yard", "Digital yard & forecast");
const stockHref = await firstLink(page, "/yard", /STK-\d+/);
if (stockHref) await shot(page, stockHref, "18-stock", "Stock item, QR & movement ledger");
await shot(page, "/loadsheets", "19-loadsheets", "Load sheets");
await shot(page, "/fleet", "20-fleet", "Fleet");
const vHref = await firstLink(page, "/fleet", /AH21|CV19|TR20/);
if (vHref) await shot(page, vHref, "21-vehicle", "Vehicle — defects, checks, fuel");
await shot(page, "/plant", "22-plant", "Plant & equipment (LOLER/PUWER)");
await shot(page, "/procurement", "23-procurement", "Procurement");
await shot(page, "/audit", "24-audit", "Audit history");
await shot(page, "/settings", "25-settings", "Settings");

// public scaffold QR view (no auth)
const pubCtx = await browser.newContext({ viewport: { width: 1360, height: 940 } });
const pubPage = await pubCtx.newPage();
if (scaffoldPublicUrl) {
  const url = scaffoldPublicUrl.trim();
  const path = url.replace(/^https?:\/\/[^/]+/, "");
  await shot(pubPage, path, "26-public-qr", "Public QR scafftag view (safe info only)");
}
await pubCtx.close();

// ---- Mobile, worker ----
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const mpage = await mctx.newPage();
await login(mpage, "scaffolder@allheightswales.co.uk");
await shot(mpage, "/supervisor", "27-mobile-myjobs", "Mobile — My Jobs (worker)");
const mjob = await firstLink(mpage, "/supervisor", /JOB-\d+/);
if (mjob) await shot(mpage, mjob, "28-mobile-job", "Mobile — job details");
await shot(mpage, "/dashboard", "29-mobile-dashboard", "Mobile — dashboard");
await mctx.close();

await ctx.close();
await browser.close();

writeFileSync(`${OUT}/manifest.json`, JSON.stringify(captured, null, 2));
console.log(`\nDone. ${captured.length} screenshots in ${OUT}`);

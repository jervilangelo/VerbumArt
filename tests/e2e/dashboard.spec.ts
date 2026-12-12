import { execFile } from "node:child_process";
import { promisify } from "node:util";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Phase 7 journey: approved quotation → Studio → worker render with quality gates → poster
 * revision → publisher queue, plus role controls, keyboard flow, 375 px navigation and empty and
 * failed states. The local poster worker runs with the ephemeral local stack's secret key
 * (E2E_WORKER_SECRET_KEY, exported by scripts/ci-supabase-env.mjs); it is never given to the app.
 */
const databaseAvailable = process.env.E2E_DATABASE === "available";
const workerKey = process.env.E2E_WORKER_SECRET_KEY;
test.skip(!databaseAvailable, "needs a local Supabase database");
test.skip(({ isMobile }) => isMobile, "journeys run once; the 375 px check sets its own viewport");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const PASSWORD = "e2e-password-123456";
const owner = { name: "Dana Editor", email: `dash-owner-${run}@verbumart.test` };
const viewer = { name: "Vic Viewer", email: `dash-viewer-${run}@verbumart.test` };
const slug = `dash-${run}`;
const HARVEST = "Small faithfulness in the field makes great harvests.";
let posterPath = "";

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function signIn(page: Page, email: string) {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/auth/);
}

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

async function drainWorker() {
  const { stdout, stderr } = await promisify(execFile)(
    process.execPath,
    ["workers/drain-posters.ts", "--max", "3"],
    {
      env: {
        ...process.env,
        E2E_WORKER_SECRET_KEY: "",
        VERBUMART_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        SUPABASE_SECRET_KEY: workerKey ?? "",
      },
      timeout: 120_000,
    },
  );
  return `${stdout}\n${stderr}`;
}

test("an editor goes from an approved quotation to a poster in Studio", async ({ page }) => {
  await page.goto("/auth?mode=signup");
  await page.getByLabel("Your name").fill(owner.name);
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
  await page.getByLabel("Workspace name").fill("Dash Press");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}$`));

  // Empty states, each with a first action.
  for (const [path, id] of [
    ["studio", "studio-empty"],
    ["posters", "posters-empty"],
    ["queue", "queue-empty"],
    ["history", "history-empty"],
    ["calendar", "calendar-empty"],
  ] as const) {
    await page.goto(`/w/${slug}/${path}`);
    await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId(id).getByRole("link")).toHaveCount(path === "calendar" ? 0 : 1);
  }
  await expectAccessible(page);

  // Approve a quotation and find artwork (fixture museum metadata in the test environment).
  await page.goto(`/w/${slug}/quotes`);
  const add = page.getByTestId("add-quote-form");
  await add.getByLabel("Quotation").fill(HARVEST);
  await add.getByLabel("Author as cited").fill("Ada Penhallow");
  await add.getByLabel("Topics").fill("perseverance");
  await add.getByRole("button", { name: "Add quotation" }).click();
  await page.getByTestId("quote-list").locator("a", { hasText: "Small faithfulness" }).click();
  const verify = page.getByTestId("verify-form");
  await verify.getByLabel("Passage in the edition").fill(HARVEST);
  await verify.getByLabel("Edition checked").fill("The Lamp and the Road (first edition)");
  await verify.getByLabel("Page or section").fill("p. 9");
  await verify.getByLabel("The author is confirmed").check();
  await verify.getByLabel("Reuse decision").selectOption("cleared");
  await verify.getByLabel("How you checked it").fill("Facsimile of the first edition.");
  await verify.getByRole("button", { name: "Record verification" }).click();
  await expect(page.getByTestId("quote-status")).toContainText("Eligible");
  await page.getByTestId("find-artwork-form").getByRole("button", { name: "Find artwork" }).click();
  await expect(page.getByTestId("find-artwork-result")).toContainText("passed every gate", {
    timeout: 20_000,
  });

  // Studio, driven from the keyboard after reaching the form.
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Studio" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}/studio$`));
  const studio = page.getByTestId("studio-form");
  await expect(studio.getByRole("radio", { name: /Small faithfulness/ })).toBeChecked();
  await expect(page.getByTestId("studio-match").first()).toContainText("Match");
  await expect(studio.getByRole("radio", { name: /Wheat/ }).first()).toBeChecked();
  await expectAccessible(page);
  await studio.getByLabel("Crop focus").focus();
  await page.keyboard.press("Tab");
  await expect(studio.getByRole("button", { name: "Generate poster" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(new RegExp(`/w/${slug}/posters\\?requested=1$`));
  await expect(page.getByRole("status").filter({ hasText: "Render queued" })).toBeVisible();
  await expect(page.getByTestId("run-row").first()).toHaveAttribute("data-state", "queued");
  await expectAccessible(page);
});

test("the worker renders the poster and the page announces it", async ({ page }) => {
  test.skip(!workerKey, "needs the local worker key");
  await signIn(page, owner.email);
  await page.goto(`/w/${slug}/posters`);
  await expect(page.getByTestId("run-row").first()).toHaveAttribute("data-state", "queued");

  const log = await drainWorker();
  expect(log).toContain("Processed 1 run(s).");
  // A failed run prints "<id>: failed <code> <message>"; surface it instead of a missing poster.
  expect(log).not.toMatch(/: failed /);

  // The poller notices completion without a reload.
  await expect(page.getByTestId("run-row").first()).not.toHaveAttribute("data-state", /queued|running/, {
    timeout: 30_000,
  });
  await expect(page.getByTestId("poster-list")).toContainText("Small faithfulness", { timeout: 15_000 });
  await page.getByTestId("poster-list").locator("a").first().click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}/posters/[0-9a-f-]{36}$`));
  posterPath = new URL(page.url()).pathname;

  await expect(page.getByTestId("poster-preview")).toBeVisible();
  await expect(page.getByTestId("poster-preview")).toHaveAttribute(
    "src",
    /\/storage\/v1\/object\/sign\/posters\//,
  );
  const status = page.getByTestId("qc-status");
  await expect(status).toHaveAttribute("data-status", /passed|review/);
  await expectAccessible(page);

  // Resolve any soft flags with evidence; an empty submission is refused inline.
  if ((await status.getAttribute("data-status")) === "review") {
    const forms = page.locator("[data-testid^='resolve-']");
    const first = forms.first();
    await first.getByLabel("Evidence").fill("short");
    await first.getByLabel("Evidence").evaluate((el) => el.removeAttribute("minlength"));
    await first.getByRole("button", { name: "Resolve flag" }).click();
    await expect(first.getByText("Give at least 10 characters of evidence.")).toBeVisible();
    while ((await forms.count()) > 0) {
      const form = forms.first();
      await form.getByLabel("Evidence").fill("The wheat harvest painting fits the quotation directly.");
      await form.getByRole("button", { name: "Resolve flag" }).click();
      await expect(form.getByTestId("form-status")).toContainText("Flag resolved.");
      await page.reload();
    }
  }
  await expect(page.getByTestId("qc-status")).toHaveAttribute("data-status", "passed");
});

test("the publisher reviews the draft in the queue", async ({ page }) => {
  test.skip(!workerKey, "needs the local worker key");
  await signIn(page, owner.email);
  await page.goto(`/w/${slug}/queue`);
  const draft = page.getByTestId("queue-draft").first();
  await expect(draft).toContainText("Small faithfulness");
  await expect(draft.getByRole("button", { name: "Approve" })).toBeDisabled();
  await expect(page.getByTestId("publishing-status")).toContainText("Publishing off");
  await draft.getByRole("link", { name: "Review revision" }).click();
  await expect(page).toHaveURL(new RegExp(`${posterPath}$`));

  await page.goto(`/w/${slug}`);
  await expect(page.getByTestId("pipeline-tiles")).toContainText("Ready drafts");
  await expect(page.getByTestId("pipeline-tiles")).toContainText("1");
  await expectAccessible(page);
});

test("a viewer sees posters but no studio or editing controls", async ({ page, browser }) => {
  await signIn(page, owner.email);
  await page.goto(`/w/${slug}/settings/members`);
  const form = page.getByTestId("invite-form");
  await form.getByLabel("Email address").fill(viewer.email);
  await form.getByLabel("Role").selectOption("viewer");
  await form.getByRole("button", { name: "Create invitation" }).click();
  const inviteUrl = await page.getByTestId("invite-link").inputValue();

  const guest = await newPage(browser);
  await guest.goto(inviteUrl);
  await guest.getByRole("link", { name: "Create an account" }).click();
  await guest.getByLabel("Your name").fill(viewer.name);
  await guest.getByLabel("Email").fill(viewer.email);
  await guest.getByLabel("Password").fill(PASSWORD);
  await guest.getByRole("button", { name: "Create account" }).click();
  await guest.getByRole("button", { name: "Accept invitation" }).click();
  await expect(guest.getByTestId("workspace-role")).toHaveText("Viewer");

  await guest.goto(`/w/${slug}/studio`);
  await expect(guest.getByTestId("studio-readonly")).toBeVisible();
  await expect(guest.getByTestId("studio-form")).toHaveCount(0);
  if (posterPath) {
    await guest.goto(posterPath);
    await expect(guest.getByTestId("rerender-form")).toHaveCount(0);
  }
  await guest.goto(`/w/${slug}/queue`);
  await expect(guest.getByRole("button", { name: "Approve" })).toHaveCount(0);

  // The API refuses regardless of what the UI shows.
  const workspaceId = await guest.evaluate(async () => {
    const response = await fetch("/api/v1/workspaces");
    const body = (await response.json()) as { data: { id: string; slug: string }[] };
    return body.data[0]?.id ?? "";
  });
  const denied = await guest.request.post(`/api/v1/workspaces/${workspaceId}/posters`, {
    headers: { origin: new URL(guest.url()).origin },
    data: { matchId: crypto.randomUUID(), templateId: crypto.randomUUID(), requestKey: crypto.randomUUID() },
  });
  expect(denied.status()).toBe(403);
  const body = (await denied.json()) as { error: { code: string; requestId: string } };
  expect(body.error.code).toBe("insufficient_role");
  expect(body.error.requestId).toBeTruthy();
});

test("at 375 px the workspace navigation collapses to a labelled menu", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signIn(page, owner.email);
  await page.goto(`/w/${slug}/posters`);
  const nav = page.getByRole("navigation", { name: "Workspace" });
  const summary = nav.locator("summary");
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("Posters");
  await summary.click();
  await nav.getByRole("link", { name: "Calendar" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}/calendar$`));
  await expect(summary).toContainText("Calendar");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await expectAccessible(page);
});

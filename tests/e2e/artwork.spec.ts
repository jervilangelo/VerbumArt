import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 4 journey. In the CI `test` environment the providers serve recorded CC0 metadata
 * snapshots (lib/artwork/fixtures), so no live museum API is called.
 */
const databaseAvailable = process.env.E2E_DATABASE === "available";
test.skip(!databaseAvailable, "needs a local Supabase database");
test.skip(({ isMobile }) => isMobile, "journeys run once, at desktop width");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const email = `artie-${run}@verbumart.test`;
const slug = `art-${run}`;
const HARVEST = "Small faithfulness in the field makes great harvests.";

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

test("an eligible quotation is matched with ranked public-domain artwork", async ({ page }) => {
  await page.goto("/auth?mode=signup");
  await page.getByLabel("Your name").fill("Artie Editor");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("e2e-password-123456");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
  await page.getByLabel("Workspace name").fill("Art Press");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}$`));

  await page.goto(`/w/${slug}/artwork`);
  await expect(page.getByTestId("artwork-empty")).toBeVisible();

  await page.goto(`/w/${slug}/quotes`);
  const add = page.getByTestId("add-quote-form");
  await add.getByLabel("Quotation").fill(HARVEST);
  await add.getByLabel("Author as cited").fill("Ada Penhallow");
  await add.getByLabel("Topics").fill("perseverance");
  await add.getByRole("button", { name: "Add quotation" }).click();
  await page.getByTestId("quote-list").locator("a", { hasText: "Small faithfulness" }).click();
  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);

  // Not eligible yet: no artwork search offered.
  await expect(page.getByTestId("find-artwork-form")).toHaveCount(0);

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
  const panel = page.getByTestId("match-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("match-row").first()).toContainText("Wheat");
  await expect(panel).toContainText("Public domain");
  await expect(panel.getByRole("link", { name: "Rights evidence" }).first()).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  await expectAccessible(page);

  await page.goto(`/w/${slug}/artwork`);
  await expect(page.getByTestId("artwork-grid")).toContainText("Stacks of Wheat");
  await expectAccessible(page);
});

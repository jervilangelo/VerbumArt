import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Phase 3 journeys: quotation library, verification gates, revisions and source permissions. */
const databaseAvailable = process.env.E2E_DATABASE === "available";
test.skip(!databaseAvailable, "needs a local Supabase database");
test.skip(({ isMobile }) => isMobile, "journeys run once, at desktop width");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const PASSWORD = "e2e-password-123456";
const email = `quill-${run}@verbumart.test`;
const slug = `quotes-${run}`;
const LAMP = "A small lamp, kept faithfully, will outlast the brightest bonfire.";

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function signIn(page: Page) {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
}

async function addQuote(page: Page, text: string) {
  const form = page.getByTestId("add-quote-form");
  await form.getByLabel("Quotation").fill(text);
  await form.getByLabel("Author as cited").fill("Ada Penhallow");
  await form.getByLabel("Work").fill("The Lamp and the Road");
  await form.getByLabel("Page or section").fill("ch. 3, p. 41");
  await form.getByLabel("Topics").fill("hope");
  await form.getByRole("button", { name: "Add quotation" }).click();
  await expect(page.getByTestId("form-status").first()).toContainText("Quotation added");
}

test("an editor adds a quotation and verifies it word for word", async ({ page }) => {
  await page.goto("/auth?mode=signup");
  await page.getByLabel("Your name").fill("Quill Editor");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
  await page.getByLabel("Workspace name").fill("Quote Press");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}$`));

  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Quotations" }).click();
  await expect(page.getByTestId("quotes-empty")).toBeVisible();
  await expectAccessible(page);

  await addQuote(page, LAMP);
  const list = page.getByTestId("quote-list");
  await expect(list).toContainText(LAMP);
  await expect(list).toContainText("Needs review");

  await list.locator("a", { hasText: "A small lamp" }).click();
  await expect(page.getByTestId("block-reasons")).toContainText("Not verified");
  await expectAccessible(page);

  const verify = page.getByTestId("verify-form");
  await verify.getByLabel("Passage in the edition").fill(`“${LAMP}”`);
  await verify.getByLabel("Edition checked").fill("The Lamp and the Road (first edition)");
  await verify.getByLabel("Page or section").fill("ch. 3, p. 41");
  await verify.getByLabel("The author is confirmed").check();
  await verify.getByLabel("Reuse decision").selectOption("cleared");
  await verify.getByLabel("How you checked it").fill("Compared with a facsimile of the first edition.");
  await verify.getByRole("button", { name: "Record verification" }).click();

  await expect(page.getByTestId("quote-status")).toContainText("Verified · exact");
  await expect(page.getByTestId("quote-status")).toContainText("Eligible");
  await expect(page.getByTestId("verification-history")).toContainText("first edition");
});

test("a duplicate shows hints and a paraphrase cannot be passed off as exact", async ({ page }) => {
  await signIn(page);
  await page.goto(`/w/${slug}/quotes`);
  await addQuote(page, `“${LAMP}”`);
  await expect(page.getByTestId("duplicate-hints")).toContainText("Same wording");

  await addQuote(page, "Keep your little lamp lit and it will outlive any bonfire.");
  await page.getByTestId("quote-list").locator("a", { hasText: "Keep your little lamp" }).click();
  const verify = page.getByTestId("verify-form");
  await verify.getByLabel("Passage in the edition").fill(LAMP);
  await verify.getByLabel("Edition checked").fill("The Lamp and the Road (first edition)");
  await verify.getByLabel("Page or section").fill("ch. 3, p. 41");
  await verify.getByLabel("The author is confirmed").check();
  await verify.getByLabel("Reuse decision").selectOption("cleared");
  await verify.getByLabel("How you checked it").fill("The edition's wording differs.");
  await verify.getByRole("button", { name: "Record verification" }).click();
  await expect(page.getByTestId("quote-status")).toContainText("Paraphrase");
  await expect(page.getByTestId("block-reasons")).toContainText("Paraphrase");
});

test("revising keeps the earlier revision's evidence and retires it from selection", async ({ page }) => {
  await signIn(page);
  await page.goto(`/w/${slug}/quotes?filter=eligible`);
  await page.getByTestId("quote-list").locator("a", { hasText: "A small lamp" }).first().click();
  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
  const originalUrl = page.url();

  await page.getByText("Edit as a new revision").click();
  const revise = page.getByTestId("revise-quote-form");
  await revise.getByLabel("Quotation").fill(`${LAMP} Keep it trimmed.`);
  await revise.getByRole("button", { name: "Save as new revision" }).click();
  await expect(page).not.toHaveURL(originalUrl);
  await expect(page.getByTestId("block-reasons")).toContainText("Not verified");

  await page.goto(originalUrl);
  await expect(page.getByText("This is an earlier revision.")).toBeVisible();
  await expect(page.getByTestId("verification-history")).toContainText("Verified · exact");
  await expect(page.getByTestId("block-reasons")).toContainText("Replaced by a newer revision");
  await expect(page.getByTestId("verify-form")).toHaveCount(0);
});

test("retiring removes a quotation from the current list", async ({ page }) => {
  await signIn(page);
  await page.goto(`/w/${slug}/quotes`);
  await page.getByTestId("quote-list").locator("a", { hasText: "Keep your little lamp" }).click();
  await page.getByRole("button", { name: "Retire quotation" }).click();
  await page.getByLabel("Reason for retiring").fill("Paraphrase, not usable.");
  await page.getByRole("button", { name: "Retire", exact: true }).click();
  await expect(page.getByTestId("block-reasons")).toContainText("Retired");

  await page.goto(`/w/${slug}/quotes?filter=retired`);
  await expect(page.getByTestId("quote-list")).toContainText("Keep your little lamp");
  await page.goto(`/w/${slug}/quotes`);
  await expect(page.getByTestId("quote-list")).not.toContainText("Keep your little lamp");
});

test("sources refuse automated access without recorded permission", async ({ page }) => {
  await signIn(page);
  await page.goto(`/w/${slug}/settings/sources`);
  await expect(page.getByTestId("source-row").first()).toContainText("Manual entry");
  await expectAccessible(page);

  const form = page.getByTestId("create-source-form");
  await form.getByLabel("Name").fill("Example feed");
  await form.getByLabel("Website").fill("https://feed.example.org");
  await form.getByLabel("Access mode").selectOption("feed");
  await form.getByRole("button", { name: "Add source" }).click();
  await expect(form.getByText("Automated access needs recorded permission from the source.")).toBeVisible();

  // What was typed survives the validation error.
  await expect(form.getByLabel("Name")).toHaveValue("Example feed");
  await expect(form.getByLabel("Access mode")).toHaveValue("feed");
  await form.getByLabel("Automated access").selectOption("granted");
  await form.getByLabel("Permission evidence (URL)").fill("https://feed.example.org/terms");
  await form.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByTestId("source-row").filter({ hasText: "Example feed" })).toContainText(
    "Official feed",
  );
});

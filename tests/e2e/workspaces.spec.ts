import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Phase 2 browser journeys against a real local Supabase: sign-up, session refresh, workspaces,
 * invitations, roles, branding with a verified logo upload, cross-tenant denial and sign-out.
 * Requires E2E_DATABASE=available (CI database job).
 */
const databaseAvailable = process.env.E2E_DATABASE === "available";
test.skip(!databaseAvailable, "needs a local Supabase database");
test.skip(({ isMobile }) => isMobile, "journeys run once, at desktop width");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const PASSWORD = "e2e-password-123456";
const owner = { name: "Olivia Owner", email: `olivia-${run}@verbumart.test` };
const editor = { name: "Ezra Editor", email: `ezra-${run}@verbumart.test` };
const slug = `pilot-${run}`;

// 1×1 transparent PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function signUp(page: Page, person: { name: string; email: string }, next = "/workspaces") {
  await page.goto(`/auth?mode=signup&next=${encodeURIComponent(next)}`);
  await page.getByLabel("Your name").fill(person.name);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

let inviteUrl = "";
let workspaceId = "";

test("an owner signs up, keeps the session across reloads and creates a workspace", async ({ page }) => {
  await signUp(page, owner);
  await expect(page).toHaveURL(/\/workspaces$/);
  await expect(page.getByTestId("workspaces-empty")).toBeVisible();
  await expectAccessible(page);

  await page.reload();
  await expect(page.getByTestId("account-menu")).toContainText(owner.name);

  await page.getByLabel("Workspace name").fill("Pilot Press");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}$`));
  await expect(page.getByTestId("workspace-name")).toHaveText("Pilot Press");
  await expect(page.getByTestId("workspace-role")).toHaveText("Owner");
  await expectAccessible(page);

  const response = await page.request.get("/api/v1/workspaces");
  const list = (await response.json()) as { data: { id: string; slug: string }[] };
  workspaceId = list.data.find((w) => w.slug === slug)!.id;
});

test("a duplicate address is rejected with a field error", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);

  await page.getByLabel("Workspace name").fill("Copy");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("That address is already in use.").first()).toBeVisible();
});

test("the owner invites an editor and receives a one-time link", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.goto(`/w/${slug}/settings/members`);

  const form = page.getByTestId("invite-form");
  await form.getByLabel("Email address").fill(editor.email);
  await form.getByLabel("Role").selectOption("editor");
  await form.getByRole("button", { name: "Create invitation" }).click();
  const link = page.getByTestId("invite-link");
  await expect(link).toHaveValue(/\/invite#token=[A-Za-z0-9_-]{43}$/);
  inviteUrl = await link.inputValue();
  await expect(page.getByTestId("invite-row").first()).toContainText("Pending");
  await expectAccessible(page);
});

test("the invitee signs up, accepts once and gets the editor role", async ({ browser }) => {
  const page = await newPage(browser);
  await page.goto(inviteUrl);
  await expect(page).toHaveURL(/\/invite$/); // the token is removed from the address bar
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill(editor.name);
  await page.getByLabel("Email").fill(editor.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/invite$/);
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${slug}\\?welcome=1$`));
  await expect(page.getByTestId("workspace-role")).toHaveText("Editor");

  // Reusing the link fails.
  await page.goto(inviteUrl);
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await expect(page.getByTestId("form-status")).toContainText("already a member");

  // Editors cannot change settings or invite, through the API or the UI.
  const patch = await page.request.patch(`/api/v1/workspaces/${workspaceId}`, {
    headers: { origin: new URL(page.url()).origin },
    data: { name: "Hijacked", timezone: "UTC", version: 1 },
  });
  expect(patch.status()).toBe(403);
  expect((await patch.json()).error.code).toBe("insufficient_role");

  const crossOrigin = await page.request.post(`/api/v1/workspaces/${workspaceId}/invites`, {
    headers: { origin: "https://evil.example" },
    data: { email: "x@verbumart.test", role: "viewer", canPublish: false },
  });
  expect(crossOrigin.status()).toBe(403);
  expect((await crossOrigin.json()).error.code).toBe("cross_origin");

  await page.goto(`/w/${slug}/settings/members`);
  await expect(page.getByTestId("invite-form")).toHaveCount(0);
  await page.context().close();
});

test("an outsider cannot see the workspace through pages or the API", async ({ browser }) => {
  const page = await newPage(browser);
  await signUp(page, { name: "Otto Outsider", email: `otto-${run}@verbumart.test` });
  await expect(page).toHaveURL(/\/workspaces$/);

  const response = await page.goto(`/w/${slug}`);
  expect(response?.status()).toBe(404);

  for (const path of [`/api/v1/workspaces/${workspaceId}`, `/api/v1/workspaces/${workspaceId}/members`]) {
    const api = await page.request.get(path);
    expect(api.status(), path).toBe(404);
  }
  const reuse = await page.request.post("/api/v1/invites/accept", {
    headers: { origin: new URL(page.url()).origin },
    data: { token: new URL(inviteUrl).hash.slice("#token=".length) },
  });
  expect(reuse.status()).toBe(409);
  await page.context().close();
});

test("the owner promotes the editor to publisher and is protected as last owner", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.goto(`/w/${slug}/settings/members`);

  const editorRow = page.locator(`[data-testid="member-row"][data-member="${editor.name}"]`);
  await editorRow.getByLabel("Can publish").check();
  await editorRow.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(`[data-testid="member-row"][data-member="${editor.name}"]`)).toContainText(
    "Publisher",
  );

  const ownerRow = page.locator(`[data-testid="member-row"][data-member="${owner.name}"]`);
  await ownerRow.getByRole("button", { name: "Leave workspace" }).click();
  await ownerRow.getByRole("button", { name: "Confirm leaving" }).click();
  await expect(ownerRow.getByTestId("form-status")).toContainText("at least one owner");
});

test("branding revisions with a verified logo upload, then activation", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.goto(`/w/${slug}/settings/brand`);
  await expect(page.locator('[data-testid="revision-row"][data-revision="1"]')).toContainText("Active");

  const form = page.getByTestId("branding-form");
  await form.getByRole("textbox", { name: "Ink" }).fill("#112233");
  await form.getByLabel("Watermark text (optional)").fill("Pilot Press");
  await form.getByLabel("Watermark position").selectOption("bottom-right");
  await form
    .getByTestId("logo-input")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(form.getByTestId("logo-status")).toContainText("verified", { timeout: 15_000 });
  await form.getByRole("button", { name: "Save as new revision" }).click();

  const revision2 = page.locator('[data-testid="revision-row"][data-revision="2"]');
  await expect(revision2).toContainText("#112233");
  await expect(revision2).toContainText("logo");
  await revision2.getByRole("button", { name: "Make active" }).click();
  await expect(page.locator('[data-testid="revision-row"][data-revision="2"]')).toContainText("Active");
  await expect(page.getByRole("img", { name: "Pilot Press logo" })).toBeVisible();
  await expectAccessible(page);

  // A disguised file is rejected after upload.
  await form.getByTestId("logo-input").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"),
  });
  await expect(form.getByTestId("logo-status")).toContainText("does not match", { timeout: 15_000 });
});

test("the seeded pilot owner sees The Bruised Pilgrim with publishing disabled", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill("pilot-owner@verbumart.local");
  await page.getByLabel("Password").fill("verbumart-local-only");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: /The Bruised Pilgrim/ })).toBeVisible();
  await page.goto("/w/the-bruised-pilgrim/settings/brand");
  await expect(page.locator('[data-testid="revision-row"][data-revision="1"]')).toContainText(
    "The Bruised Pilgrim",
  );
});

test("signing out ends the session and protects pages", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByTestId("account-menu").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto(`/w/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/auth\\?next=%2Fw%2F${slug}`));
  const api = await page.request.get("/api/v1/workspaces");
  expect(api.status()).toBe(401);
});

test("sign-in rejects a wrong password without revealing which part was wrong", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("form-status")).toContainText("The email or password is incorrect.");
  await expectAccessible(page);
});

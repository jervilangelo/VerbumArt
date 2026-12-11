import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

/** The visible logo image must have decoded (naturalWidth > 0), proving the asset was served. */
async function expectVisibleLogoLoaded(page: Page) {
  const logo = page.getByTestId("brand-logo").first().locator("img:visible");
  await expect(logo).toHaveCount(1);
  await expect
    .poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0);
  return logo;
}

test.describe("application shell", () => {
  test("renders the landing page with brand, landmarks and honest status", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/VerbumArt/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Verified words, composed with art." }),
    ).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByTestId("availability")).toContainText("Accounts and workspaces are open");
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
    await expectVisibleLogoLoaded(page);
  });

  test("serves favicon, app icons, manifest and Open Graph image", async ({ page, request }) => {
    await page.goto("/");
    const head = page.locator("head");
    await expect(head.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
    await expect(head.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
    await expect(head.locator('meta[property="og:image"]')).toHaveCount(1);

    for (const path of [
      "/favicon.ico",
      "/icon.svg",
      "/apple-icon.png",
      "/opengraph-image.png",
      "/brand/icon-512.png",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
    }

    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest).toMatchObject({
      name: "VerbumArt",
      theme_color: "#284437",
      background_color: "#FAF8F4",
    });
  });

  test("has no automatically detectable accessibility violations in light theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expectNoAxeViolations(page);
  });

  test("follows the system dark preference and stays accessible", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const logo = await expectVisibleLogoLoaded(page);
    await expect(logo).toHaveAttribute("src", /horizontal-dark\.svg/);
    await expectNoAxeViolations(page);
  });

  test("switches theme from the toggle and remembers the choice", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await page.getByRole("button", { name: "Colour theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe("rgb(25, 27, 25)"); // Night #191B19

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("offers a skip link to the main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await skip.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });

  test("lays out without horizontal overflow", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("collapses navigation into a labelled menu on small screens", async ({ page, isMobile }) => {
    await page.goto("/");
    const primaryNav = page.getByRole("navigation", { name: "Primary" });
    if (!isMobile) {
      await expect(primaryNav.getByRole("link", { name: "Workflow" })).toBeVisible();
      return;
    }
    await expect(primaryNav).toBeHidden();
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await page.getByRole("menuitem", { name: "Principles" }).click();
    await expect(page).toHaveURL(/#principles$/);
  });

  test("shows the branded not-found page with a 404 status", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "This page is not in the collection." })).toBeVisible();
  });
});

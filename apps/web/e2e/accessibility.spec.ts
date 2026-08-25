import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Axe on the three catalogue surfaces. Accessibility is part of done, not a Phase 7 cleanup
 * item (CLAUDE.md rule 8), so a violation fails the phase rather than filing a ticket.
 */
const PAGES = [
  { name: "home", path: "/" },
  { name: "category", path: "/category/drama" },
  { name: "film", path: "/film/the-last-tram" },
];

for (const { name, path } of PAGES) {
  test(`${name} has no axe violations`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).first().waitFor();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    expect(results.violations).toEqual([]);
  });
}

test("the whole viewer path is reachable with a keyboard", async ({ page }) => {
  await page.goto("/");

  // The skip link is the first thing Tab reaches, and it moves focus into the content.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

  // Tabbing forward eventually lands on a film link, and Enter follows it.
  for (let index = 0; index < 40; index += 1) {
    await page.keyboard.press("Tab");
    const href = await page.evaluate(() => document.activeElement?.getAttribute("href") ?? "");
    if (href.startsWith("/film/")) {
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/film\//);
      return;
    }
  }

  throw new Error("no film link was reachable by keyboard from the home page");
});

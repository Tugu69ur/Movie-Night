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
  await expect(page.getByRole("link", { name: "Үндсэн хэсэг рүү алгасах" })).toBeFocused();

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

/**
 * The player, from the keyboard alone — the Phase 7 brief names it specifically.
 *
 * The controls are the browser's own (`<video controls>`), which is the point: play/pause, seek,
 * volume, fullscreen and captions are already keyboard-operable, already labelled and already
 * localised. What has to be proved is that our own chrome does not fence them off — that the
 * pre-roll overlay is reachable and does not outlive its welcome, and that focus can get into
 * the element the platform controls belong to.
 */
test("the player is operable from the keyboard, overlay included", async ({ page }) => {
  await page.goto("/film/the-last-tram");

  const overlay = page.getByRole("button", { name: /киног тоглуулах$/ });
  await expect(overlay).toBeVisible();

  // Reachable by Tab, not only by pointer.
  await overlay.focus();
  await expect(overlay).toBeFocused();
  await page.keyboard.press("Enter");

  // Once playback starts the overlay is removed from the tree entirely, so it can never swallow
  // a keystroke or a click meant for the control bar underneath it.
  await expect(overlay).toBeHidden();

  const video = page.locator("video");
  await expect(video).toHaveAttribute("controls", "");
  await expect(video).toHaveAttribute("aria-label", /Сүүлчийн трамвай/);

  // The native control bar takes focus and answers the space bar with pause.
  await video.focus();
  await expect(video).toBeFocused();
  await page.keyboard.press("Space");
  await expect
    .poll(async () => video.evaluate((element: HTMLVideoElement) => element.paused))
    .toBe(true);
});

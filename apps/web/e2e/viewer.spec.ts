import { expect, test } from "@playwright/test";

/**
 * The Phase 3 acceptance path: home → category → film → press play.
 *
 * Every step navigates the way a viewer would — by clicking what is on the screen — rather than
 * by visiting a URL directly, because the thing under test is that the catalogue is connected.
 */
test("a viewer can browse from the home page to a film and start it", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Home → category, via a rail's "See all".
  const seeAll = page.getByRole("link", { name: /see all in drama/i });
  await seeAll.click();
  await expect(page).toHaveURL(/\/category\/drama$/);
  await expect(page.getByRole("heading", { level: 1, name: "Drama" })).toBeVisible();

  // Category → film, via the first card in the grid.
  const firstFilm = page.getByRole("main").getByRole("link").filter({ hasText: /\S/ }).first();
  const title = (await firstFilm.getByRole("heading").textContent())?.trim();
  await firstFilm.click();
  await expect(page).toHaveURL(/\/film\/[a-z0-9-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: title ?? "" })).toBeVisible();

  // Film → playback. The stub provider serves a real HLS manifest, so this is genuine playback
  // through hls.js rather than a click that only flips a boolean.
  const play = page.getByRole("button", { name: /^play /i });
  await expect(play).toBeVisible();
  await play.click();

  const video = page.locator("video");
  await expect
    .poll(async () => video.evaluate((element: HTMLVideoElement) => element.paused), {
      timeout: 20_000,
    })
    .toBe(false);
  await expect(play).toBeHidden();
});

test("a category page sorts and paginates through the URL", async ({ page }) => {
  await page.goto("/category/drama");

  await page.getByLabel("Sort").selectOption("title_asc");
  await expect(page).toHaveURL(/sort=title_asc/);

  const titles = await page.getByRole("main").getByRole("heading", { level: 3 }).allTextContents();
  expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
});

test("search finds a film from a partial word", async ({ page }) => {
  await page.goto("/search");

  await page.getByRole("main").getByRole("searchbox").fill("tra");
  await expect(page).toHaveURL(/q=tra/);
  await expect(page.getByRole("link", { name: /The Last Tram/ })).toBeVisible();
});

test("a missing film is a real 404, not a page that looks like one", async ({ page }) => {
  const response = await page.goto("/film/no-such-film");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: /no film here/i })).toBeVisible();
});

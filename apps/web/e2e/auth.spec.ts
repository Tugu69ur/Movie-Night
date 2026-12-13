import { expect, test } from "@playwright/test";

/** The seeded viewer, with three rows of watch history behind it (supabase/seed.sql). */
const VIEWER = { email: "viewer@movienight.test", password: "movienight-dev" };

test("signing in reveals the continue-watching rail, and signing out hides it again", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Үргэлжлүүлэн үзэх" })).toBeHidden();

  await page.getByRole("link", { name: "Бүртгүүлэх", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Имэйл").fill(VIEWER.email);
  await page.getByLabel("Нууц үг").fill(VIEWER.password);
  await page.getByRole("button", { name: "Нэвтрэх" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Үргэлжлүүлэн үзэх" })).toBeVisible();
  // Two unfinished films are seeded; the completed one must not appear.
  await expect(page.getByRole("progressbar", { name: /Сүүлчийн трамвай/ })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: /Буцаалтын журам/ })).toBeHidden();

  await page.getByRole("button", { name: "Гарах" }).click();
  await expect(page.getByRole("link", { name: "Бүртгүүлэх", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Үргэлжлүүлэн үзэх" })).toBeHidden();
});

test("a signed-in viewer resumes a film where they left it", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Имэйл").fill(VIEWER.email);
  await page.getByLabel("Нууц үг").fill(VIEWER.password);
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL("/");

  // Seeded at 300 seconds into The Last Tram.
  await page.goto("/film/the-last-tram");
  await page.getByRole("button", { name: /киног тоглуулах$/i }).click();

  const video = page.locator("video");
  await expect
    .poll(async () => video.evaluate((element: HTMLVideoElement) => element.currentTime), {
      timeout: 20_000,
    })
    .toBeGreaterThan(290);
});

test("the sign-in form rejects a bad address before it reaches the network", async ({ page }) => {
  await page.goto("/login");

  await page.getByLabel("Имэйл").fill("not-an-email");
  await page.getByLabel("Нууц үг").fill("movienight-dev");
  await page.getByRole("button", { name: "Нэвтрэх" }).click();

  await expect(page.getByText("Зөв имэйл хаяг оруулна уу.")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("playback position is written back, so the film resumes on the next visit", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Имэйл").fill(VIEWER.email);
  await page.getByLabel("Нууц үг").fill(VIEWER.password);
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL("/");

  // Proofreader has no seeded history, so anything found on the second visit was written here.
  await page.goto("/film/proofreader");
  await page.getByRole("button", { name: /киног тоглуулах$/i }).click();

  const video = page.locator("video");
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);

  // Seeking and pausing is the flush path the player owes a viewer who stops mid-film; waiting
  // out the ten-second interval would test the same write and cost ten seconds to do it.
  await video.evaluate((el: HTMLVideoElement) => {
    el.currentTime = 260;
    el.pause();
  });

  await page.reload();
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime), { timeout: 20_000 })
    .toBeGreaterThan(250);
});

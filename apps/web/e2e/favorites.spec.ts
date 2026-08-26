import { expect, test } from "@playwright/test";

/** The seeded viewer. Favourites are one of the two things an account buys (PLAN §1). */
const VIEWER = { email: "viewer@movienight.test", password: "movienight-dev" };

async function signIn(page: Parameters<Parameters<typeof test>[1]>[0]["page"]) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(VIEWER.email);
  await page.getByLabel("Password").fill(VIEWER.password);

  // Wait for hydration before submitting. Clicking a server-rendered form that React has not
  // claimed yet performs a native submit, which never reaches the sign-in handler — the first
  // draft of this spec did exactly that and looked like a credentials failure.
  await expect(page.locator("form[method='post']")).toBeAttached();
  await page.waitForFunction(() => {
    const form = document.querySelector("form");
    return form !== null && Object.keys(form).some((key) => key.startsWith("__react"));
  });

  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
}

/**
 * Serial: both specs write to one shared fixture database, and the second asserts a view count
 * it just moved. Run in parallel they would race each other rather than test anything.
 */
test.describe.configure({ mode: "serial" });

test("an anonymous visitor is not offered favourites at all", async ({ page }) => {
  await page.goto("/film/the-last-tram");

  // The prompt to create an account is the anonymous affordance; a Save button that only says
  // "sign in first" would be worse than the prompt already there.
  await expect(page.getByRole("button", { name: /favourites/i })).toBeHidden();

  await page.goto("/favorites");
  await expect(page).toHaveURL(/\/login\?next=%2Ffavorites/);
});

test("a viewer can save a film, find it on the favourites page, and unsave it", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/film/the-last-tram");

  const save = page.getByRole("button", { name: "Add The Last Tram to favourites" });
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await save.click();

  // The same button, now reporting the other state — that is what a screen reader hears.
  const saved = page.getByRole("button", { name: "Remove The Last Tram from favourites" });
  await expect(saved).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "Favourites" }).click();
  await expect(page).toHaveURL("/favorites");
  await expect(page.getByRole("link", { name: /The Last Tram/ })).toBeVisible();

  // And it survives a reload, which is what proves the row was written rather than cached.
  await page.reload();
  await expect(page.getByRole("link", { name: /The Last Tram/ })).toBeVisible();

  // Put it back, so the next run starts where this one did.
  await page.goto("/film/the-last-tram");
  await page.getByRole("button", { name: "Remove The Last Tram from favourites" }).click();
  await expect(page.getByRole("button", { name: "Add The Last Tram to favourites" })).toBeVisible();

  await page.goto("/favorites");
  await expect(page.getByRole("link", { name: /The Last Tram/ })).toBeHidden();
});

/**
 * The Phase 6 view-counting rule, from the outside.
 *
 * The rule itself is enforced and proven in the database (`pnpm db:verify`, and the pgTAP
 * suite): under thirty seconds does not count, and a session counts once however often it
 * reports. What this spec adds is the half those cannot see — that the player actually reports,
 * with a session id, after thirty seconds of real playback.
 *
 * Played at 4× so thirty seconds of film costs about eight seconds of test, and deliberately no
 * faster: the player only counts forward steps under two seconds, so a dragged scrubber cannot
 * earn a view, and at sixteen times the gaps between `timeupdate` events would exceed that and
 * legitimately count nothing.
 *
 * Nothing reloads while it is accumulating. A reload destroys the player, and the count starts
 * again from zero — which is how the first draft of this spec managed to watch nothing at all.
 */
test("thirty seconds of playback registers exactly one view for the session", async ({ page }) => {
  const viewCount = async () => {
    const text =
      (await page
        .getByText(/[\d,]+ views/)
        .first()
        .textContent()) ?? "";
    const match = /([\d,]+) views/.exec(text);
    if (match === null) throw new Error(`no view count in "${text}"`);
    return Number.parseInt(match[1].replaceAll(",", ""), 10);
  };

  const watchPast = async (seconds: number) => {
    const video = page.locator("video");
    await page.getByRole("button", { name: /^play /i }).click();
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
    await video.evaluate((el: HTMLVideoElement) => {
      el.muted = true;
      el.playbackRate = 4;
    });
    // 4× media time, plus headroom for a slow first buffer.
    await page.waitForTimeout((seconds / 4) * 1000 + 4000);
  };

  await page.goto("/film/salt-flats");
  const before = await viewCount();

  await watchPast(40);
  await page.reload();
  await expect.poll(viewCount, { timeout: 20_000 }).toBe(before + 1);

  // The same session watching again must not count a second time. The database owns that rule;
  // this proves the player does not somehow route around it.
  await watchPast(40);
  await page.reload();
  await expect.poll(viewCount, { timeout: 10_000 }).toBe(before + 1);
});

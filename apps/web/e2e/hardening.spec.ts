import { expect, test } from "@playwright/test";

/**
 * Phase 7: the states a page owes a viewer when the network is not there, and the rate limiter
 * seen from the browser.
 *
 * These take the connection away with `context.setOffline`, which is a real transport failure —
 * requests reject the way they do on a train — rather than a stubbed route that returns an
 * error. That distinction matters, because the thing under test is exactly what a failure with
 * no status code and no body looks like from inside the app.
 */

/** The seeded viewer. Favourites need an account (PLAN §1). */
const VIEWER = { email: "viewer@movienight.test", password: "movienight-dev" };

async function signIn(page: Parameters<Parameters<typeof test>[1]>[0]["page"]) {
  await page.goto("/login");
  await page.getByLabel("Имэйл").fill(VIEWER.email);
  await page.getByLabel("Нууц үг").fill(VIEWER.password);

  // Wait for hydration: clicking a form React has not claimed yet performs a native submit that
  // never reaches the sign-in handler, and it reads as a credentials failure.
  await expect(page.locator("form[method='post']")).toBeAttached();
  await page.waitForFunction(() => {
    const form = document.querySelector("form");
    return form !== null && Object.keys(form).some((key) => key.startsWith("__react"));
  });

  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL("/");
}

test("losing the connection says so once, at the top, and takes it back", async ({
  page,
  context,
}) => {
  await page.goto("/");

  const banner = page.getByText(/интернэтгүй байна/i);
  await expect(banner).toBeHidden();

  await context.setOffline(true);
  await expect(banner).toBeVisible();

  await context.setOffline(false);
  await expect(banner).toBeHidden();
});

test("a favourite that cannot reach the server tells the viewer instead of springing back", async ({
  page,
  context,
}) => {
  await signIn(page);
  await page.goto("/film/the-last-tram");

  // Matched on either label rather than on "Add …": `favorites.spec.ts` saves and unsaves this
  // same film as the same viewer, and both suites share one fixture database, so the starting
  // state of the star is whatever that spec last left behind. What is under test here is the
  // failure, which is identical in both directions.
  const toggle = page.getByRole("button", { name: /хадгалах/ });
  await expect(toggle).toBeVisible();

  await context.setOffline(true);
  await toggle.click();

  // The failure mode this guards: the optimistic star flips, rolls back, and nothing explains
  // why — which is indistinguishable from a broken button.
  await expect(page.getByRole("status").getByText(/интернэт холболтгүй байна/i)).toBeVisible();

  await context.setOffline(false);
});

test("search still works, now that it goes through a rate-limited RPC", async ({ page }) => {
  // The whole search path changed in Phase 7 — `textSearch` on a SELECT became a POSTed
  // `search_film_ids` RPC, because a GET runs read-only and a read-only transaction cannot
  // write a counter. Ranking, prefix matching and paging all had to survive that.
  await page.goto("/search?q=трам");
  await expect(page.getByRole("link", { name: /Сүүлчийн трамвай/ })).toBeVisible();

  await page.goto("/search?q=zzzznothinghere");
  await expect(page.getByText("Тохирох кино олдсонгүй")).toBeVisible();

  // A query with nothing searchable in it is a bad link, not an error: the page asks again.
  await page.goto("/search?q=%21%21%21");
  await expect(page.getByRole("heading", { name: "Хайлт" })).toBeVisible();
});

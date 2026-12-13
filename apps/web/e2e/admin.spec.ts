import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Both seeded from supabase/seed.sql; only the first is promoted to `admin`. */
const ADMIN = { email: "admin@movienight.test", password: "movienight-dev" };
const VIEWER = { email: "viewer@movienight.test", password: "movienight-dev" };

/**
 * Serial, because these share one fixture database.
 *
 * Three of the specs below assert exact counts — 14 films, 2 drafts — and the lifecycle spec
 * creates a film. Run in parallel those race, and the failure looks like a counting bug in the
 * dashboard rather than two tests standing on each other. The lifecycle film is also deliberately
 * left out of every category and never featured, so while it exists it is invisible to the viewer
 * and accessibility specs running in other files against the same database.
 */
test.describe.configure({ mode: "serial" });

async function signIn(page: Parameters<Parameters<typeof test>[1]>[0]["page"], who: typeof ADMIN) {
  await page.goto("/login");
  await page.getByLabel("Имэйл").fill(who.email);
  await page.getByLabel("Нууц үг").fill(who.password);
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL("/");
}

/**
 * The Phase 4 acceptance criterion, stated exactly as the brief states it.
 *
 * This is the test that would catch a guard moved into a client component, or one that renders
 * the shell before it checks — the two ways "admin-only" quietly becomes "admin-only in the nav".
 */
test("a non-admin session hitting /admin/films is redirected to /", async ({ page }) => {
  await signIn(page, VIEWER);

  await page.goto("/admin/films");

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Кино", exact: true })).toBeHidden();
});

test("an anonymous visitor is sent to sign in, carrying where they were going", async ({
  page,
}) => {
  await page.goto("/admin");

  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
});

test("a viewer is not offered the admin link at all", async ({ page }) => {
  await signIn(page, VIEWER);

  await expect(page.getByRole("navigation", { name: "Үндсэн цэс" }).getByText("Админ")).toBeHidden();
});

test("an admin reaches the desk and sees drafts the catalogue hides", async ({ page }) => {
  await signIn(page, ADMIN);

  await page.getByRole("navigation", { name: "Үндсэн цэс" }).getByRole("link", { name: "Админ" }).click();
  await expect(page).toHaveURL("/admin");

  // 14 seeded films across 6 categories — the dashboard counts what RLS lets an admin see,
  // which for a viewer session would have been 12.
  await expect(page.getByText("14 кино · 6 ангилал.")).toBeVisible();
  await expect(page.getByText("Ноорог", { exact: true }).first()).toBeVisible();

  await page
    .getByRole("navigation", { name: "Админ цэс" })
    .getByRole("link", { name: "Кино" })
    .click();
  await expect(page).toHaveURL("/admin/films");

  // A draft is invisible to the catalogue and present here; that difference is the point.
  await expect(page.getByRole("cell", { name: "Ноорог" }).first()).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(15); // 14 films plus the header row
});

test("filtering the table to drafts narrows it to the two seeded ones", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/admin/films");

  await page.getByLabel("Төлөв").selectOption("draft");

  await expect(page).toHaveURL(/status=draft/);
  await expect(page.getByRole("row")).toHaveCount(3); // 2 drafts plus the header row
});

/**
 * Reordering, and then putting it back.
 *
 * Written to be order-agnostic and self-restoring rather than asserting the seeded order. The
 * fixture database outlives a single run — `reuseExistingServer` reuses whatever is already on
 * the port — so a spec that moved Comedy above Drama and left it there passed once and failed
 * every time after, on a precondition that had nothing to do with what it was testing.
 */
test("the category order is operable from the keyboard, not only by dragging", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/admin/categories");

  // Scoped to the ordered list: the header nav is a list of <li> too.
  const rows = page
    .getByRole("list", { name: "Харагдах дарааллаарх ангиллууд" })
    .getByRole("listitem");
  await expect(rows.first()).toBeVisible();

  // The row's own button carries its name, so nothing here hard-codes which category is second.
  const secondUp = rows.nth(1).getByRole("button", { name: / дээш зөөх$/ });
  const second =
    (await secondUp.getAttribute("aria-label"))?.replace(/ дээш зөөх$/, "") ?? "";
  expect(second).not.toBe("");

  await secondUp.click();
  await expect(rows.first()).toContainText(second);

  // Surviving a reload is what proves the RPC ran rather than just local state.
  await page.reload();
  await expect(rows.first()).toContainText(second);

  // Put it back, so the next run starts where this one did.
  await rows
    .first()
    .getByRole("button", { name: `${second} доош зөөх` })
    .click();
  await expect(rows.nth(1)).toContainText(second);
  await page.reload();
  await expect(rows.nth(1)).toContainText(second);
});

/**
 * The film form, end to end: create, publish, delete.
 *
 * The brief's stated acceptance criterion is only the redirect above, but the form is the largest
 * thing Phase 4 builds and nothing before this spec writes through it. What this proves is the
 * whole chain — `react-hook-form` + `zodResolver` over `filmInputSchema`, the slug derived from
 * the title, the insert under an admin RLS policy, "Save as draft" and "Publish" as genuinely
 * distinct acts, and the confirmed delete — rather than that the page renders.
 */
test("an admin can create a film, publish it, and delete it again", async ({ page, browser }) => {
  const title = `Aurora Test Reel ${Date.now()}`;
  const slug = title.toLowerCase().replaceAll(" ", "-");

  await signIn(page, ADMIN);
  await page.goto("/admin/films/new");

  await page.getByLabel("Нэр").fill(title);

  // The slug follows the title until someone edits it: the public URL is derived, not typed.
  await expect(page.getByLabel("URL хаяг")).toHaveValue(slug);

  await page.getByLabel("Товч агуулга").fill("Хүлээн авах туршилтын богино кино.");
  await page.getByLabel("Үргэлжлэх хугацаа (минут)").fill("12");
  await page.getByLabel("Гарсан он").fill("2026");

  await page.getByRole("button", { name: "Ноорог болгон хадгалах" }).click();

  // A created film lands on its own edit page, which is also how we learn its id.
  await expect(page).toHaveURL(/\/admin\/films\/[0-9a-f-]{36}\/edit/);
  await expect(page.getByText(`${title} ноорог хэлбэрээр хадгалагдлаа.`)).toBeVisible();
  const editUrl = page.url();

  await page.goto(`/admin/films?q=${encodeURIComponent("Aurora Test Reel")}`);
  await expect(page.getByRole("cell", { name: "Ноорог" })).toBeVisible();

  // Whether the public can see it is a question only an anonymous session can answer. RLS lets an
  // admin read drafts, so asserting this on `page` would prove nothing at all.
  const anon = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const anonPage = await anon.newPage();
  await anonPage.goto(`/film/${slug}`);
  await expect(anonPage.getByRole("heading", { name: title })).toBeHidden();

  // Publishing is a second, deliberate act rather than a status dropdown.
  await page.goto(editUrl);
  await page.getByRole("button", { name: "Нийтлэх", exact: true }).click();
  await expect(page.getByText(`${title} нийтлэгдлээ.`)).toBeVisible();

  await page.goto(`/admin/films?q=${encodeURIComponent("Aurora Test Reel")}`);
  await expect(page.getByRole("cell", { name: "Нийтэлсэн" })).toBeVisible();

  // And now that same anonymous visitor reaches it. That difference is what publishing means.
  await anonPage.goto(`/film/${slug}`);
  await expect(anonPage.getByRole("heading", { name: title })).toBeVisible();
  await anon.close();

  // Delete is confirmed, never immediate.
  await page.goto(editUrl);
  await page.getByRole("button", { name: "Устгах" }).click();
  await expect(page.getByRole("heading", { name: "Энэ киног устгах уу?" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Устгах" }).click();

  await expect(page).toHaveURL("/admin/films");
  await page.goto(`/admin/films?q=${encodeURIComponent("Aurora Test Reel")}`);
  await expect(page.getByRole("cell", { name: title })).toBeHidden();
});

/**
 * Category create, rename and delete.
 *
 * The reorder spec above goes through an RPC, which is a POST like any other. These three are the
 * only places the admin panel issues a bare INSERT, PATCH and DELETE from the browser, so this is
 * the spec that would catch them being rejected before they ever reach a policy.
 *
 * The category is created hidden from viewers, which keeps it out of the catalogue that the
 * viewer and accessibility specs are reading from the same database while this runs.
 */
test("an admin can create, rename and delete a category", async ({ page }) => {
  const name = `Aurora Test Strand ${Date.now()}`;
  const renamed = `${name} Revised`;

  await signIn(page, ADMIN);
  await page.goto("/admin/categories");

  const list = page.getByRole("list", { name: "Харагдах дарааллаарх ангиллууд" });

  await page.getByRole("button", { name: "Шинэ ангилал" }).click();
  await page.getByLabel("Нэр").fill(name);
  await expect(page.getByLabel("URL хаяг")).toHaveValue(name.toLowerCase().replaceAll(" ", "-"));
  await page.getByLabel("Үзэгчдэд харагдах").uncheck();
  await page.getByRole("button", { name: "Хадгалах" }).click();

  await expect(page.getByText(`${name} үүсгэгдлээ.`)).toBeVisible();

  // New categories sort to the end, never above an order someone deliberately arranged.
  const row = list.getByRole("listitem").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await expect(list.getByRole("listitem").last()).toContainText(name);
  await expect(row).toContainText("нууц");

  await row.getByRole("button", { name: "Засах" }).click();
  await page.getByLabel("Нэр").fill(renamed);
  await page.getByRole("button", { name: "Хадгалах" }).click();

  await expect(page.getByText(`${renamed} хадгалагдлаа.`)).toBeVisible();
  await expect(list.getByRole("listitem").filter({ hasText: renamed })).toHaveCount(1);

  await list
    .getByRole("listitem")
    .filter({ hasText: renamed })
    .getByRole("button", { name: "Устгах" })
    .click();
  await expect(page.getByRole("heading", { name: `${renamed}-ыг устгах уу?` })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Устгах" }).click();

  await expect(page.getByText(`${renamed} устгагдлаа.`)).toBeVisible();
  await expect(list.getByRole("listitem").filter({ hasText: renamed })).toHaveCount(0);
});

/**
 * Curated order within a category.
 *
 * The last Phase 4 page without a spec. It writes through `reorder_films_in_category`, and the
 * reload is the part that matters: the list moves optimistically on click, so only a round trip
 * distinguishes a persisted order from local state that will vanish on the next navigation.
 *
 * The move is undone at the end. `film_categories.position` is what the curated sort reads, and
 * the viewer specs are paginating that same category in another worker while this runs.
 */
test("an admin can reorder the films inside a category, and it sticks", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/admin/categories");

  await page
    .getByRole("list", { name: "Харагдах дарааллаарх ангиллууд" })
    .getByRole("listitem")
    .filter({ hasText: "Драм" })
    .getByRole("link", { name: "Кино" })
    .click();

  await expect(page).toHaveURL(/\/admin\/categories\/[0-9a-f-]{36}/);

  const rows = page
    .getByRole("list", { name: "Тохируулсан дарааллаарх кинонууд" })
    .getByRole("listitem");
  await expect(rows.first()).toBeVisible();

  // The row's own move button carries its title, which is how we name it without hard-coding
  // whichever film the seed happens to have put second.
  const secondUp = rows.nth(1).getByRole("button", { name: / дээш зөөх$/ });
  const second =
    (await secondUp.getAttribute("aria-label"))?.replace(/ дээш зөөх$/, "") ?? "";
  expect(second).not.toBe("");

  await secondUp.click();
  await expect(rows.first()).toContainText(second);

  await page.reload();
  await expect(rows.first()).toContainText(second);

  // Put it back, and prove the restore round-tripped too.
  await rows
    .first()
    .getByRole("button", { name: `${second} доош зөөх` })
    .click();
  await expect(rows.nth(1)).toContainText(second);
  await page.reload();
  await expect(rows.nth(1)).toContainText(second);
});

/**
 * Axe over the admin surfaces.
 *
 * The catalogue sweep in `accessibility.spec.ts` is anonymous, and none of these pages exist
 * without a session — but the panel is where the dense UI lives: a sortable table, a
 * twenty-field form, a reorderable list and a modal dialog. Rule 8 applies to the desk as much
 * as to the shop front.
 */
const ADMIN_PAGES = [
  { name: "the dashboard", path: "/admin" },
  { name: "the films table", path: "/admin/films" },
  { name: "the film form", path: "/admin/films/new" },
  { name: "the category manager", path: "/admin/categories" },
];

for (const { name, path } of ADMIN_PAGES) {
  test(`${name} has no axe violations`, async ({ page }) => {
    await signIn(page, ADMIN);
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).first().waitFor();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    expect(results.violations).toEqual([]);
  });
}

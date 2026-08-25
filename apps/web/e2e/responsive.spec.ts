import { expect, test } from "@playwright/test";

/**
 * The three widths the brief names. The assertion is on the rendered column count rather than on
 * a class name, so a Tailwind breakpoint change that actually breaks the layout is caught and a
 * refactor that does not is left alone.
 */
const WIDTHS = [
  { label: "phone", width: 375, columns: 1 },
  { label: "tablet", width: 768, columns: 2 },
  { label: "desktop", width: 1440, columns: 5 },
];

for (const { label, width, columns } of WIDTHS) {
  test(`the category grid is ${columns} column(s) at ${label} width`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/category/drama");

    const grid = page.getByRole("main").getByRole("list").last();
    const templateColumns = await grid.evaluate(
      (element) => getComputedStyle(element).gridTemplateColumns,
    );

    expect(templateColumns.split(" ").length).toBe(columns);
  });

  test(`the page does not scroll sideways at ${label} width`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("heading", { level: 1 }).first().waitFor();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

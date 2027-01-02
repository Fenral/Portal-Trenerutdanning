import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Alle menysidene for hver rolle skal være helt uten funn mot WCAG 2.2 AA,
 * også de som ikke regnes som alvorlige. Nye menypunkter kommer med av seg
 * selv, fordi adressene leses fra menyen.
 */
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const roles = [
  { alias: "student", name: "deltaker", width: 390 },
  { alias: "teacher", name: "kurslærer", width: 390 },
  { alias: "admin", name: "administrator", width: 1280 },
] as const;

for (const role of roles) {
  test(`menysidene for ${role.name} har ingen WCAG-funn`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        return /^trenerportal:(velkomstguide|sidetips)/.test(key)
          ? "1"
          : read.call(this, key);
      };
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/test-login?as=${role.alias}`);

    const paths = await page.locator("nav a[href]").evaluateAll((links) => [
      ...new Set(
        links
          .map((link) => new URL((link as HTMLAnchorElement).href))
          .filter((url) => /^\/(student|teacher|admin)\b/.test(url.pathname))
          .map((url) => url.pathname + url.search),
      ),
    ]);
    expect(paths.length).toBeGreaterThan(5);

    await page.setViewportSize({ width: role.width, height: 900 });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Kartet tegnes av Leaflet. Alle stedene står også i lista på siden.
      const { violations } = await new AxeBuilder({ page })
        .withTags(WCAG)
        .exclude(".leaflet-container")
        .analyze();
      expect
        .soft(
          violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`),
          path,
        )
        .toEqual([]);
    }
  });
}

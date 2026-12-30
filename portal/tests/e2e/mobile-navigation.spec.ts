import { expect, test } from "@playwright/test";

// Menyen skal stå låst i bunnen på telefon, som i en app: stående og på tvers,
// uansett hvor langt siden er rullet.

const roles = ["student-selma", "teacher-t3", "admin"] as const;
const phones = [
  { name: "stående", viewport: { width: 360, height: 740 } },
  { name: "på tvers", viewport: { width: 844, height: 390 } },
] as const;

for (const { name, viewport } of phones) {
  test.describe(`telefon ${name}`, () => {
    test.use({ viewport, isMobile: true, hasTouch: true });

    for (const role of roles) {
      test(`${role}: menyen står i bunnen også når siden rulles`, async ({
        page,
      }) => {
        await page.goto(`/test-login?as=${role}`);
        const menu = page
          .getByRole("navigation", { name: "Hovedmeny" })
          .filter({ visible: true });
        await expect(menu).toHaveCount(1);
        await expect(menu.getByRole("listitem")).toHaveCount(5);

        for (const top of [0, 200, 100_000]) {
          await page.evaluate(
            (y) => window.scrollTo({ top: y, behavior: "instant" }),
            top,
          );
          const box = await menu.boundingBox();
          expect(box?.x).toBe(0);
          expect(box?.width).toBe(viewport.width);
          expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(
            viewport.height,
          );
        }
      });
    }
  });
}

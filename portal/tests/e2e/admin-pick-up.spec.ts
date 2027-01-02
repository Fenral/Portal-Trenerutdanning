import { expect, test } from "@playwright/test";

const SOURCE = "b1020000-0000-0000-0000-000000000001";
const TARGET = "b1020000-0000-0000-0000-000000000002";

// Trener 2 · 2026 er over. Thea brukes ikke av andre tester.
test("admin henter opp en deltaker fra fjorårets kurs", async ({ page }) => {
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${TARGET}`);
  await page.getByRole("link", { name: /^Hent opp/ }).click();

  const submit = page.getByRole("button", { name: /^Hent opp/ });
  await expect(submit).toBeDisabled();
  await page.getByLabel("Søk etter navn").fill("Thea");
  await page.getByRole("checkbox", { name: /Thea Bakke/ }).check();
  await submit.click();
  // Kurset i testdataene har ikke læringsløp, så alt skal stå som før.
  await expect(
    page.getByText("Thea Bakke kan ikke hentes opp før kurset har læringsløp"),
  ).toBeVisible();
  await page.goto(`/admin/courses/${SOURCE}`);
  await expect(
    page
      .locator("article", { hasText: "Thea Bakke" })
      .getByText("Aktiv", { exact: true }),
  ).toBeAttached();
});

import { expect, test } from "@playwright/test";

const courseRunId = "b1030000-0000-0000-0000-000000000001";

test("teacher sees a clearly marked 20-person demo cohort", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.getByRole("link", { name: "Deltakere" }).click();

  await expect(page.getByText("DEMO", { exact: true })).toBeVisible();

  const rows = page
    .getByRole("region", { name: "Deltakerliste" })
    .locator("tbody tr");
  await expect(rows).toHaveCount(20);
  // Standardrekkefølgen er «Mest alvorlig først»: Jonas må følges opp.
  await expect(rows.nth(0)).toContainText("Jonas «henger etter»");
  await expect(rows.nth(0)).toContainText("Må følges opp");

  // Andre klikk snur kolonnen: mest gjennomført øverst.
  await page.getByRole("button", { name: "Pensum", exact: true }).click();
  await page.getByRole("button", { name: "Pensum", exact: true }).click();
  await expect(rows.nth(0)).toContainText("Kari Ferdig");
  await expect(rows.nth(0)).toContainText("100 %");

  await page.goto("/teacher");
  // Eksamen vurderes av administrator og står ikke i kurslærerens kø.
  await expect(
    page.getByRole("heading", { name: "Krever din handling" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /^Til vurdering/ }),
  ).toHaveCount(0);
});

test("administrator sees the same demo stories first", async ({ page }) => {
  await page.goto("/test-login?as=admin");
  await page.goto("/admin");
  await expect(
    page.getByRole("link", { name: /^Eksamen til vurdering/ }).first(),
  ).toBeVisible();
  await page.goto(`/admin/courses/${courseRunId}`);

  const rows = page.getByRole("article");
  await expect(rows).toHaveCount(20);
  await expect(rows.nth(0)).toContainText("Kari Ferdig");
  await expect(rows.nth(0)).toContainText("100 %");
  await expect(rows.nth(1)).toContainText("Trond «50%»");
  await expect(rows.nth(1)).toContainText("Pensum3 av 4");
  await expect(rows.nth(2)).toContainText("Jonas «henger etter»");
  await expect(rows.nth(2)).toContainText("Pensum1 av 4");
});

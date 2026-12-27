import { expect, test } from "@playwright/test";

test("teacher records a session the participant caught up on another course", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=teacher-t2");
  await page.goto(
    "/teacher/attendance?kurs=b1020000-0000-0000-0000-000000000001",
  );
  const thea = page.getByRole("listitem").filter({ hasText: "Thea Bakke" });
  await thea.getByLabel("Fravær", { exact: true }).check();
  await thea.getByLabel(/^Tatt igjen/).check();
  await expect(thea.getByLabel("Timer fravær")).toHaveCount(0);
  await thea.getByLabel("Hvor").fill("Trener 2 · Losby GK");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Lagre" }).click();

  await expect(thea.getByText("Registrert", { exact: true })).toBeAttached();
  await expect(thea.getByLabel(/^Tatt igjen/)).toBeChecked();
  await expect(thea.getByLabel("Hvor")).toHaveValue("Trener 2 · Losby GK");
});

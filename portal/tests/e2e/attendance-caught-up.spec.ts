import { expect, test } from "@playwright/test";

test("teacher records a participant from another course who catches up here", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=teacher-t2");
  await page.goto(
    "/teacher/attendance?kurs=b1020000-0000-0000-0000-000000000001",
  );
  const section = page.getByRole("region", { name: "Fra andre kurs" });
  await section.getByText("Legg til").click();
  await section.getByLabel("Navn").fill("Marius");
  await section.getByRole("button", { name: "Søk" }).click();

  const hit = section
    .getByRole("list", { name: "Treff" })
    .getByRole("listitem")
    .filter({ hasText: "Marius Kvale" });
  await expect(hit).toContainText("Trener 2 · 2027");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await hit.getByRole("button", { name: /^Før/ }).click();

  await expect(page.getByRole("status")).toContainText("er ført");
  const row = section.getByRole("listitem").filter({ hasText: "Tar igjen" });
  await expect(row).toContainText("Marius Kvale");

  await row.getByRole("button", { name: /^Fjern/ }).click();
  await expect(page.getByRole("status")).toContainText("fjernet");
  await expect(row).toHaveCount(0);
});

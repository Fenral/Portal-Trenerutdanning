import { expect, test } from "@playwright/test";

test("teacher records absence in whole hours and sees live attendance", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.getByRole("link", { name: "Deltakere" }).click();
  await page.getByRole("button", { name: "Kari Ferdig", exact: true }).click();
  await page.getByRole("link", { name: "Profil", exact: true }).click();

  await expect(
    page.getByText("100 %, krav oppfylt", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("8 t", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Planlagte minutter")).toHaveCount(0);
  await expect(page.getByLabel("Tilstede minutter")).toHaveCount(0);

  const firstSession = page.getByRole("article").filter({
    hasText: "Samling 1",
  });
  // «Fravær» uten markerte timer gjelder hele samlingen (7 t).
  await firstSession.getByLabel("Fravær", { exact: true }).check();

  await expect(
    page.getByText("83 %, krav oppfylt", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("1 t", { exact: true })).toBeVisible();
});

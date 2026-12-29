import { expect, test } from "@playwright/test";

/**
 * Siden skal oppleves som koblet sammen (Sivert 2026-12-27): der et emne
 * nevnes, går klikket rett til akkurat det elementet.
 */
test("deltakeren går rett til neste samling fra tidslinja", async ({
  page,
}) => {
  await page.goto("/test-login?as=student");
  await page.goto("/student/content");
  await expect(page).toHaveURL(/\/student\/studieplan\?.*krav=pensum/);
  await expect(page.getByRole("list", { name: "Temaer" })).toBeVisible();
  await page.goto("/student/studielop");
  await page.getByRole("link", { name: /^Neste samling / }).click();
  await expect(page).toHaveURL(/\/student\/sessions\/[0-9a-f-]{36}/);
});

test("kurslæreren går fra eksamen til deltakeren og videre til samlingen", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/eksamen");
  const student = page.locator('main th a[href^="/teacher/participants/"]');
  const name = await student.first().innerText();
  await student.first().click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.locator('main a[href^="/teacher/sessions/"]').first().click();
  await expect(page).toHaveURL(/\/teacher\/sessions\/[0-9a-f-]{36}/);
});

test("admin går fra deltakerlista rett til deltakeren i kurset", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/deltakere");
  const link = page.locator('main a[href*="/deltaker/"]').first();
  const name = await link.innerText();
  await link.click();
  await expect(page).toHaveURL(/\/admin\/courses\/.+\/deltaker\//);
  await expect(page.getByRole("heading", { name })).toBeVisible();
});

import { expect, test } from "@playwright/test";

const T3_COURSE_URL = "/admin/courses/b1030000-0000-0000-0000-000000000001";
const T2_COURSE_URL = "/admin/courses/b1020000-0000-0000-0000-000000000001";

test("kurssiden viser progresjon per krav, og hele raden er klikkbar", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await expect(page).toHaveURL(/\/admin\/courses$/);
  await page.goto(T3_COURSE_URL);

  const row = page.locator("article", { hasText: "Kari Ferdig" });
  for (const label of ["Samlinger", "Pensum", "Praksis", "Eksamen"]) {
    await expect(row.locator("dt", { hasText: label })).toBeAttached();
  }

  // Et felt langt fra navnet åpner deltakeren.
  const box = await row.boundingBox();
  if (!box) throw new Error("Raden er ikke synlig");
  await row.click({ position: { x: box.width / 2, y: 4 } });
  await expect(
    page.getByRole("heading", { level: 1, name: "Kari Ferdig" }),
  ).toBeVisible();
});

test("«Flytt til» åpner lista uten å åpne deltakeren", async ({ page }) => {
  await page.goto("/test-login?as=admin");
  await expect(page).toHaveURL(/\/admin\/courses$/);
  await page.goto(T2_COURSE_URL);

  const row = page.locator("article", { hasText: "Henrik Aas" });
  await row.locator("summary", { hasText: "Flytt til" }).click();
  await expect(
    row.getByRole("button", { name: /^Flytt Henrik Aas til / }).first(),
  ).toBeVisible();
  expect(page.url()).toContain(T2_COURSE_URL);
});

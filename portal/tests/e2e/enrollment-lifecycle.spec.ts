import { expect, test } from "@playwright/test";

const T2_COURSE_URL = "/admin/courses/b1020000-0000-0000-0000-000000000001";

test("admin withdraws a participant and reopens with one click", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await expect(page).toHaveURL(/\/admin\/courses$/);

  await page.goto(T2_COURSE_URL);
  await expect(page.getByRole("article")).toHaveCount(3);

  const card = page.locator("article", { hasText: "Henrik Aas" });
  await expect(card.getByText("Aktiv", { exact: true })).toBeAttached();

  await card.locator("summary", { hasText: "Merk sluttet" }).click();
  await card
    .getByLabel("Begrunnelse for at Henrik Aas har sluttet")
    .fill("Sluttet i klubben");
  await card.getByRole("button", { name: "Lagre" }).click();

  await expect(
    page.getByText("Deltakeren er merket som sluttet", { exact: false }),
  ).toBeVisible();
  await expect(card.getByText("Sluttet", { exact: true })).toBeVisible();
  await expect(card.getByText("Begrunnelse: Sluttet i klubben")).toBeVisible();

  await card.getByRole("button", { name: "Gjenåpne" }).click();

  await expect(
    page.getByText("Deltakeren er gjenåpnet", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(card.getByText("Aktiv", { exact: true })).toBeAttached();
});

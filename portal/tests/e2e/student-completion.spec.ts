import { expect, test } from "@playwright/test";

test("a student can complete a reach-end lesson and sees updated progress", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-emil");
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Læringsløp" })
    .click();

  const progress = page.locator("#krav-pensum summary").first();
  await expect(progress).toContainText("1 av 4");
  await page
    .getByRole("link", {
      name: "Start: Planlegging av treningsøkt",
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Planlegging av treningsøkt" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Fullfør" }).click();
  await expect(page.getByText("Fullført.")).toBeVisible();
  // Demomenyen har også en «Fullført»-lenke; statusen står i innholdet.
  await expect(
    page.getByRole("heading", { name: "Fullført", exact: true }),
  ).toBeVisible();

  // Tilbake går til temaet aktiviteten hører til, åpnet i Læringsløp.
  await page.getByRole("link", { name: "Temaet" }).click();
  await expect(progress).toContainText("2 av 4");
  await expect(
    page.getByRole("list", { name: "Temaer" }).locator("details[open]"),
  ).toHaveCount(1);
});

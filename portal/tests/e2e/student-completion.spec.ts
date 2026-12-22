import { expect, test } from "@playwright/test";

test("a student can complete a reach-end lesson and sees updated progress", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-emil");
  // Hjem er et dashbord; temalista og totalprogresjonen ligger på Pensum.
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Pensum" })
    .click();

  const progress = page.getByRole("progressbar", {
    name: "Fremdrift mot godkjenning",
  });
  await expect(progress).toHaveAttribute("aria-valuenow", "20");
  await page
    .getByRole("link", {
      name: "Fortsett aktiviteten: Planlegging av treningsøkt",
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

  // Tilbake går via temaet aktiviteten hører til.
  await page.getByRole("link", { name: "Temaet" }).click();
  await page.getByRole("main").getByRole("link", { name: "Pensum" }).click();
  await expect(progress).toHaveAttribute("aria-valuenow", "40");
});

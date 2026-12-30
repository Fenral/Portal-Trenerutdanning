import { expect, test } from "@playwright/test";

/**
 * Mentorens lenke uten innlogging. En ugyldig lenke skal ikke vise noe om
 * noen, og siden skal verken lagres eller indekseres.
 */
test("en ugyldig mentorlenke viser ingenting og lagres ikke", async ({
  page,
}) => {
  const response = await page.goto("/kontaktperson/ikke-en-gyldig-kode");
  expect(response?.headers()["cache-control"]).toContain("no-store");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");

  await expect(
    page.getByRole("heading", { name: "Lenken kan ikke brukes" }),
  ).toBeVisible();
  await expect(page.getByText("Lenken er ikke gyldig.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});

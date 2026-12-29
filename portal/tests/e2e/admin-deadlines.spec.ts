import { expect, test } from "@playwright/test";

const COURSE = "b1030000-0000-0000-0000-000000000001";

test("admin sets the three deadlines for the course and for one participant", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${COURSE}`);
  await page.getByRole("link", { name: "Frister", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Frister" })).toBeVisible();

  // Praksisen står først, forhåndsutfylt med 1. november etter kurset.
  const course = page.getByRole("group", { name: /praksis/i }).first();
  await expect(course.getByLabel("Forsøk 1")).toHaveValue("2027-11-01");
  await expect(course.getByLabel("Forsøk 2")).toHaveValue("2028-02-01");
  const original = await course.getByLabel("Forsøk 3").inputValue();

  await course.getByLabel("Forsøk 3").fill("2027-12-01");
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByRole("alert").first()).toContainText("i rekkefølge");

  await page.reload();
  await page.getByText("Endre for én deltaker").click();
  await page.getByRole("link", { name: "Ole Pettersen" }).click();
  await expect(
    page.getByRole("heading", { name: "Frister for Ole Pettersen" }),
  ).toBeVisible();
  const own = page.getByRole("group", { name: /praksis/i }).first();
  await own.getByLabel("Forsøk 3").fill("2028-06-15");
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByRole("status")).toContainText("Fristene er lagret");
  await expect(own.getByLabel("Forsøk 3")).toHaveValue("2028-06-15");

  // Kurset har fortsatt den felles fristen.
  await page.getByRole("link", { name: "Frister for hele kurset" }).click();
  await expect(course.getByLabel("Forsøk 3")).toHaveValue(original);
});

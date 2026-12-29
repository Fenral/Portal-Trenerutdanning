import { expect, test } from "@playwright/test";

const courseRunId = "b1030000-0000-0000-0000-000000000001";

test("kurslæreren ser eksamen og alt deltakeren mangler", async ({ page }) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto(`/teacher/eksamen?kurs=${courseRunId}`);
  // Resultatet er synlig, men bestått og nye frister hører til administrator.
  await expect(page.getByText("Ikke bestått").first()).toBeVisible();
  await expect(page.getByText(/^(Registrer|Ny frist|Vurder)/)).toHaveCount(0);

  await page.goto(`/teacher/participants?kurs=${courseRunId}`);
  await expect(page.getByRole("row", { name: /Amalie Solberg/ })).toBeVisible();
  await expect(page.getByText("Registrer", { exact: true })).toHaveCount(0);
  await page.goto(`/teacher/eksamen?kurs=${courseRunId}`);

  await page
    .getByRole("row", { name: /Amalie Solberg/ })
    .getByRole("link", { name: "Amalie Solberg", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Læringsløp" })).toBeVisible();
  await page.locator("main summary").filter({ hasText: "Eksamen" }).click();
  await expect(
    page.getByRole("link", { name: /inkluderende golføkt.*Til vurdering/ }),
  ).toBeVisible();
});

test("kurslæreren må oppgi kontaktinfo på en beskjed", async ({ page }) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto(`/teacher/tavle?kurs=${courseRunId}`);
  const contact = page.getByLabel("Kontaktinfo");
  await expect(contact).toHaveValue(/@/);
  await page.getByLabel("Tittel").first().fill("Ta med regntøy");
  await contact.fill("");
  await page.getByRole("button", { name: "Legg ut" }).click();
  await expect(page.getByText(/lagt ut på tavla/)).toHaveCount(0);

  await contact.fill("Liv, 900 00 000");
  await page.getByRole("button", { name: "Legg ut" }).click();
  await expect(page.getByRole("status")).toContainText("sendes på e-post");

  await page
    .locator("li")
    .filter({ hasText: "Ta med regntøy" })
    .getByText(/^Endre/)
    .click();
  await page
    .locator("li")
    .filter({ hasText: "Ta med regntøy" })
    .getByRole("button", { name: "Fjern" })
    .click();
  await expect(page.getByRole("status")).toContainText("fjernet");
});

test("deltakeren åpner presentasjonen fra samlingen", async ({ page }) => {
  await page.goto("/test-login?as=student-t2");
  await page.goto(
    "/student/sessions?kurs=b1020000-0000-0000-0000-000000000001",
  );
  await page
    .getByRole("main")
    .getByRole("link", { name: /^Samling 1/ })
    .click();
  await expect(
    page.getByRole("link", { name: /^Presentasjon/ }),
  ).toHaveAttribute("href", /trener-2\/samling-\d/);
});

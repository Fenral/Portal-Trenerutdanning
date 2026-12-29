import { expect, test, type Page } from "@playwright/test";

const HOST_COURSE = "b1020000-0000-0000-0000-000000000001";
const OWN_COURSE = "b1020000-0000-0000-0000-000000000002";

async function openAttendance(page: Page, alias: string, courseRunId: string) {
  await page.goto(`/test-login?as=${alias}`);
  await page.goto(`/teacher/attendance?kurs=${courseRunId}`);
}

const marius = (page: Page) =>
  page
    .getByRole("list", { name: /^Oppmøteføring for/ })
    .getByRole("listitem")
    .filter({ hasText: "Marius Kvale" });

test("a participant who catches up is on the list on both courses", async ({
  page,
  browser,
  baseURL,
}) => {
  // Kurslæreren der samlingen tas igjen, legger til deltakeren.
  await page.setViewportSize({ width: 390, height: 844 });
  await openAttendance(page, "teacher-t2", HOST_COURSE);
  await expect(marius(page)).toHaveCount(0);
  await page.getByText("Hit fra et annet kurs").click();
  await page.getByLabel("Navn").fill("Marius");
  await page.getByRole("button", { name: "Søk" }).click();
  const hit = page
    .getByRole("list", { name: "Treff" })
    .getByRole("listitem")
    .filter({ hasText: "Marius Kvale" });
  await expect(hit).toContainText("Trener 2 · 2027");
  const missed = await hit.locator("select option:checked").innerText();
  await hit.getByRole("button", { name: /^Legg til/ }).click();

  await expect(page.getByRole("status")).toContainText("begge kursene");
  await expect(marius(page)).toContainText("Fra Trener 2 · 2027");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  await marius(page).getByRole("radio", { name: "Til stede" }).check();
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByRole("status")).toContainText("lagret");

  // Kurslæreren på deltakerens eget kurs ser det samme og kan rette det.
  const context = await browser.newContext({ baseURL });
  const own = await context.newPage();
  await openAttendance(own, "teacher-two", OWN_COURSE);
  await own
    .getByRole("navigation", { name: "Velg samling" })
    .getByRole("link", { name: new RegExp(`^${missed}`) })
    .click();
  await expect(marius(own)).toContainText("Tar igjen på Trener 2 · 2026");
  await expect(
    marius(own).getByRole("radio", { name: "Til stede" }),
  ).toBeChecked();
  await marius(own).getByRole("radio", { name: "Fravær" }).check();
  await own.getByRole("button", { name: "Lagre" }).click();
  await expect(own.getByRole("status")).toContainText("lagret");

  await page.reload();
  await expect(
    marius(page).getByRole("radio", { name: "Fravær" }),
  ).toBeChecked();

  // Fjernes avtalen på det ene kurset, er den borte på begge.
  await marius(own)
    .getByRole("button", { name: /^Fjern/ })
    .click();
  await expect(own.getByRole("status")).toContainText("fjernet");
  await page.reload();
  await expect(marius(page)).toHaveCount(0);

  // Avtalen kan også legges inn fra deltakerens eget kurs.
  await own.getByText("Herfra til et annet kurs").click();
  await own.locator('select[name="enrollmentId"]').selectOption({
    label: "Marius Kvale",
  });
  await own.getByRole("button", { name: "Legg til" }).last().click();
  await expect(marius(own)).toContainText("Tar igjen på Trener 2 · 2026");
  await marius(own)
    .getByRole("button", { name: /^Fjern/ })
    .click();
  await expect(own.getByRole("status")).toContainText("fjernet");
  await context.close();
});

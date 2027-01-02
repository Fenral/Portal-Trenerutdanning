import { expect, test } from "@playwright/test";

const COURSE = "b1020000-0000-0000-0000-000000000002";
const SESSION = "f1020000-0000-0000-0002-000000000001";

test("admin fills a session, duplicates the course, renames it and cancels it", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const notice = page.getByRole("status");
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${COURSE}/samlinger`);
  await page.locator("summary", { hasText: "Samling 1" }).first().click();
  await page.getByRole("link", { name: "Program" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/samlinger/${SESSION}$`));

  // Programmet, presentasjonen og underviseren legges inn av administrator.
  await page.locator("summary", { hasText: "Nytt punkt" }).click();
  await page.locator("#new-start").fill("12:30");
  await page.locator("#new-title").fill("Velkommen til reisen");
  await page.getByRole("button", { name: "Legg til" }).first().click();
  await expect(notice).toContainText("Programmet er lagret");
  await expect(page).toHaveURL(new RegExp(`/samlinger/${SESSION}`));

  await page.getByText("Endre presentasjon").click();
  await page.locator("#presentation-url").fill("https://example.com/lysark");
  await page.getByLabel("Vis for deltakerne").uncheck();
  await page
    .getByRole("region", { name: "Presentasjon" })
    .getByRole("button", { name: "Lagre" })
    .click();
  await expect(page.getByText("Skjult for deltakerne")).toBeVisible();

  const lecturers = page.getByRole("region", { name: "Undervisere" });
  await lecturers.getByText("Ny underviser").click();
  await page.locator("#lecturer-new-name").fill("Per Putt");
  await lecturers.getByLabel("Har sagt ja til å dele").check();
  await page.locator("#lecturer-new-phone").fill("911 22 333");
  await lecturers.getByRole("button", { name: "Legg til" }).click();
  await expect(
    lecturers.getByRole("link", { name: "Ring Per Putt, 911 22 333" }),
  ).toBeVisible();

  // Deltakeren ser underviseren og kurslæreren, men ikke den skjulte lenken.
  await page.goto("/test-login?as=student-marius");
  await page.goto(`/student/sessions/${SESSION}`);
  await expect(page.getByText("Velkommen til reisen")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ring Per Putt, 911 22 333" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Send e-post til Tove Tokurs/ }),
  ).toBeVisible();
  await expect(
    page.locator('a[href="https://example.com/lysark"]'),
  ).toHaveCount(0);

  // Dupliser: programmet følger med til samlingen i det nye kurset.
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/new?fra=${COURSE}`);
  await page.getByLabel("Navn på kurset").fill("Trener 2 · reisen");
  await page.getByRole("button", { name: "Opprett" }).first().click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Trener 2 · reisen" }),
  ).toBeVisible();
  const course = new URL(page.url()).pathname;
  await page.goto(`${course}/samlinger`);
  await page.locator("summary", { hasText: "Samling 1" }).first().click();
  await page.getByRole("link", { name: "Program" }).first().click();
  await expect(page.getByText("Velkommen til reisen").first()).toBeVisible();

  // Navn og sted rettes, og kurset avlyses.
  await page.goto(course);
  await page.getByRole("link", { name: "Rediger navn og kurssted" }).click();
  await page.getByLabel("Navn", { exact: true }).fill("Trener 2 · endret");
  await page.getByLabel("Kurssted").fill("Losby GK");
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(notice).toContainText("Det nye kursstedet står på tavla");
  await expect(
    page.getByRole("heading", { level: 1, name: "Trener 2 · endret" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Rediger navn og kurssted" }).click();
  await page.locator("summary", { hasText: "Avlys kurset" }).click();
  await page.getByLabel("Begrunnelse").fill("For få påmeldte");
  await page.getByLabel("Jeg vil avlyse hele kurset").check();
  await page.getByRole("button", { name: "Avlys", exact: true }).click();
  await expect(page.getByText("Kurset er avlyst.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Rediger navn og kurssted" }),
  ).toHaveCount(0);
  await page.goto("/admin/courses");
  await expect(
    page.locator(`a[href="${course}"]`).getByText("Avlyst"),
  ).toBeVisible();
});

test("a teacher changes the phone number the participants see", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t2");
  await page.goto("/teacher/hjelp");
  await page.getByLabel("Mobil").fill("ring meg");
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByText("Skriv nummeret med bare tall")).toBeVisible();
  await page.getByLabel("Mobil").fill("922 33 444");
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByText("Nummeret er lagret.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Mobil")).toHaveValue("922 33 444");
});

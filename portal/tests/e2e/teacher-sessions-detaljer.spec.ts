import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Åpner en samling fra kurslærerens oversikt (én knapp per samling). */
async function openSession(page: Page, title: string) {
  await page.goto("/teacher/sessions");
  await expect(
    page.getByRole("heading", { level: 1, name: "Samlinger" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Samlingene i kurset" })
    .getByRole("link", { name: new RegExp(`^${title}(?!\\d)`) })
    .click();
  await expect(page).toHaveURL(/\/teacher\/sessions\/[0-9a-f-]{36}/);
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
}

test("teacher sees schedule, location and files for each session", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await openSession(page, "Samling 1");

  const main = page.getByRole("main");
  await expect(
    main.getByText(/søn 15\. feb\.( \d{4})? · 09:00–16:00/).first(),
  ).toBeVisible();
  await expect(
    main.getByText("I forlengelse av fellessamling 1").first(),
  ).toBeVisible();
  const files = page.getByRole("region", { name: "Filer" });
  await expect(
    files.getByRole("heading", { name: "Bare for kurslærere" }),
  ).toBeVisible();
  await expect(files.getByText("Undervisningspresentasjon")).toBeVisible();
  await expect(
    files.getByRole("heading", { name: "Delt med deltakerne" }),
  ).toBeVisible();
  await expect(files.getByText("Presentasjon fra Samling 1")).toBeVisible();

  // Signert nedlasting av lærerpresentasjonen fungerer for kurslæreren.
  const download = await page.request.get(
    "/resources/a2300000-0000-0000-0000-000000000002?download=1",
  );
  expect(download.status()).toBe(200);
  expect(download.headers()["content-disposition"]).toContain("attachment");

  // Axe med åpen oppmøteføring så skjemaet også kontrolleres.
  await page.getByText("Før oppmøte", { exact: true }).click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);

  await page
    .getByRole("navigation", { name: "Andre samlinger" })
    .getByRole("link", { name: /Neste/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Samling 2" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Filer" })
      .getByText("Ingen filer er lagt ut."),
  ).toBeVisible();
});

test("teacher records absence on the session page", async ({ page }) => {
  await page.goto("/test-login?as=teacher-t3");
  await openSession(page, "Samling 1");

  const attendance = page.getByRole("region", { name: "Oppmøte" });
  await expect(
    attendance.getByText(/✓ Oppmøte ført for 3 av \d+ deltakere/),
  ).toBeVisible();

  await attendance.getByText("Før oppmøte", { exact: true }).click();
  const participantRow = attendance
    .locator("li")
    .filter({ hasText: "Amalie Solberg" });
  await expect(participantRow.getByText("◇ Ikke registrert")).toBeVisible();

  await participantRow.getByLabel("Fravær", { exact: true }).check();
  // «Fravær» starter på hele samlingen; markerte timer i timeplanen blir
  // fraværet.
  const slots = participantRow
    .getByRole("group", { name: "Timeplan: marker timene med fravær" })
    .getByRole("button");
  await slots.nth(0).click();
  await slots.nth(1).click();
  await expect(participantRow.getByText(/^2 av \d+ t fravær/)).toBeVisible();
  await expect(attendance.getByText("1 endring ikke lagret")).toBeVisible();
  // Én lagring for hele samlingen.
  await attendance.getByRole("button", { name: "Lagre oppmøte" }).click();

  // Handlingen returnerer til samlingssiden – ikke deltakerprofilen.
  await expect(page).toHaveURL(
    /\/teacher\/sessions\/[0-9a-f-]{36}\?kurs=[0-9a-f-]{36}&notice=attendance-saved/,
  );
  await expect(page.getByText("✓ Oppmøtet er lagret.")).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Oppmøte" })
      .getByText(/✓ Oppmøte ført for 4 av \d+ deltakere · 2 med fravær/),
  ).toBeVisible();
});

test("teacher writes program and info that students see", async ({
  browser,
}) => {
  const teacher = await browser.newPage();
  await teacher.goto("/test-login?as=teacher-t3");
  await openSession(teacher, "Samling 2");

  await teacher
    .getByLabel(/Tekst til deltakerne/)
    .fill("Ta med egne køller. Mer på https://trenerloypa.vercel.app/");
  await teacher.getByRole("button", { name: "Lagre tekst" }).click();
  await expect(teacher.getByText("✓ Teksten er lagret.")).toBeVisible();

  const program = teacher.getByRole("region", { name: "Program" });
  if (!(await program.locator("details[open] form").count())) {
    await program.getByText("Legg til programpunkt").click();
  }
  await program.getByLabel("Fra").fill("09:00");
  await program.getByLabel(/^Til/).fill("10:30");
  await program.getByLabel("Hva skjer").fill("Inkludering i praksis");
  await program.getByLabel(/^Lenke/).fill("trenerloypa.vercel.app/trener-3/");
  await program.getByRole("button", { name: "Legg til" }).click();
  await expect(teacher.getByText("✓ Programmet er lagret.")).toBeVisible();

  const student = await browser.newPage();
  await student.goto("/test-login?as=student");
  await student.goto("/student/sessions");
  await student
    .getByRole("navigation", { name: "Samlingene i kurset" })
    .getByRole("link", { name: /^Samling 2(?!\d)/ })
    .click();
  const studentProgram = student.getByRole("region", { name: "Program" });
  const link = studentProgram.getByRole("link", {
    name: /Inkludering i praksis/,
  });
  await expect(link).toHaveAttribute(
    "href",
    "https://trenerloypa.vercel.app/trener-3/",
  );
  await expect(studentProgram.getByText("09:00")).toBeVisible();
  await expect(
    student
      .getByRole("region", { name: "Informasjon" })
      .getByText(/Ta med egne køller/),
  ).toBeVisible();

  // Rydd opp så seed-tilstanden består.
  await teacher.getByText(/^Endre/).click();
  await teacher.getByRole("button", { name: "Slett punktet" }).click();
  await expect(teacher.getByText("✓ Programpunktet er slettet.")).toBeVisible();
  await teacher.getByLabel(/Tekst til deltakerne/).fill("");
  await teacher.getByRole("button", { name: "Lagre tekst" }).click();
  await expect(teacher.getByText("✓ Teksten er lagret.")).toBeVisible();

  await teacher.close();
  await student.close();
});

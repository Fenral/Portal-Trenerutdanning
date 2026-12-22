import { expect, test } from "@playwright/test";

// Samme passord som seed.sql gir demobrukerne (se portal-ci.yml).
const adminPassword = process.env.E2E_DEMO_PASSWORD ?? "Nivaa-demo-2026!";

test("utdanningsansvarlig oppretter en kurslærer som lager eget passord med personlig lenke", async ({
  browser,
}) => {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const teacherEmail = `e2e.laerer.${unique}@nivaa.invalid`;
  const ownPassword = "en lang setning jeg husker";

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();

  await admin.goto("/logg-inn");
  await admin
    .getByLabel("E-post", { exact: true })
    .fill("admin.demo@nivaa.invalid");
  await admin.getByLabel("Passord", { exact: true }).fill("feil-passord-her");
  await admin.getByRole("button", { name: "Logg inn" }).click();
  await expect(admin.getByText("E-post eller passord er feil")).toBeVisible();

  await admin
    .getByLabel("E-post", { exact: true })
    .fill("admin.demo@nivaa.invalid");
  await admin.getByLabel("Passord", { exact: true }).fill(adminPassword);
  await admin.getByRole("button", { name: "Logg inn" }).click();
  await expect(admin).toHaveURL(/\/admin$/);

  await admin
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Brukere" })
    .click();
  await expect(admin.getByRole("heading", { name: "Brukere" })).toBeVisible();

  const addSection = admin
    .locator("details")
    .filter({ hasText: "Legg til person" });
  await addSection.locator("summary").click();
  await addSection.getByLabel("Navn", { exact: true }).fill("Ellen E2E-lærer");
  await addSection.getByLabel("E-post", { exact: true }).fill(teacherEmail);
  await addSection
    .getByLabel("Rolle", { exact: true })
    .selectOption("course_teacher");
  await addSection
    .getByLabel("Kurs", { exact: true })
    .selectOption({ index: 1 });
  await addSection.getByRole("button", { name: "Legg til" }).click();

  await expect(addSection.getByRole("status")).toContainText(
    "Ellen E2E-lærer er lagt til.",
  );
  const personalLink = await addSection
    .getByLabel("Personlig lenke til Ellen E2E-lærer")
    .inputValue();
  expect(personalLink).toMatch(/\/ny-tilgang\?kode=[A-Za-z0-9_-]{40,}$/);

  await admin.getByRole("button", { name: "Logg ut" }).click();
  await adminContext.close();

  const teacherContext = await browser.newContext();
  const teacher = await teacherContext.newPage();

  await teacher.goto(personalLink);
  await teacher.getByRole("button", { name: "Lag passord" }).click();

  // Lenken slipper ingen inn i portalen før eget passord er laget.
  await expect(teacher).toHaveURL(/\/bytt-passord$/);
  await teacher.goto("/teacher");
  await expect(teacher).toHaveURL(/\/bytt-passord$/);

  await teacher.getByLabel("Nytt passord").fill(ownPassword);
  await teacher.getByLabel("Gjenta passordet").fill(ownPassword);
  await teacher.getByRole("button", { name: "Lagre" }).click();
  await expect(teacher).toHaveURL(/\/teacher(\?kurs=[0-9a-f-]{36})?$/);

  // Kurslæreren når ikke administrasjonen.
  const adminResponse = await teacher.goto("/admin/brukere");
  expect(adminResponse?.status()).toBe(404);

  await teacher.goto("/teacher");
  await teacher.getByRole("button", { name: "Logg ut" }).click();

  // Lenken virker bare én gang.
  await teacher.goto(personalLink);
  await expect(
    teacher.getByText("Denne lenken er allerede brukt"),
  ).toBeVisible();

  // Det egne passordet virker.
  await teacher.goto("/logg-inn");
  await teacher.getByLabel("E-post", { exact: true }).fill(teacherEmail);
  await teacher.getByLabel("Passord", { exact: true }).fill(ownPassword);
  await teacher.getByRole("button", { name: "Logg inn" }).click();
  await expect(teacher).toHaveURL(/\/teacher(\?kurs=[0-9a-f-]{36})?$/);
  await teacherContext.close();
});

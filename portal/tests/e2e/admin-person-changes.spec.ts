import { expect, test } from "@playwright/test";

const password = "en lang setning jeg husker";

test("admin corrects a person, and the new e-mail becomes the username", async ({
  browser,
}) => {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const wrongEmail = `e2e.feil.${unique}@nivaa.invalid`;
  const rightEmail = `e2e.rett.${unique}@nivaa.invalid`;

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await admin.goto("/test-login?as=admin");
  await admin.goto("/admin/brukere");
  const add = admin
    .locator("details")
    .filter({ has: admin.getByRole("heading", { name: "Legg til person" }) });
  await add.locator("summary").click();
  await add.getByLabel("Navn", { exact: true }).fill("Feil Navn");
  await add.getByLabel("E-post", { exact: true }).fill(wrongEmail);
  await add.getByLabel("Rolle", { exact: true }).selectOption("course_teacher");
  await add.getByRole("button", { name: "Legg til" }).click();
  const link = await add
    .getByLabel("Personlig lenke til Feil Navn")
    .inputValue();

  const personContext = await browser.newContext();
  const person = await personContext.newPage();
  await person.goto(link);
  await person.getByRole("button", { name: "Lag passord" }).click();
  await person.getByLabel("Nytt passord").fill(password);
  await person.getByLabel("Gjenta passordet").fill(password);
  await person.getByRole("button", { name: "Lagre" }).click();
  await expect(person).not.toHaveURL(/bytt-passord/);
  await personContext.clearCookies();

  await admin.goto(`/admin/brukere?q=${wrongEmail}`);
  await admin.getByText("Endre Feil Navn").click();
  await admin
    .getByLabel("E-post (brukernavn)")
    .fill("admin.demo@nivaa.invalid");
  await admin.getByRole("button", { name: "Lagre" }).click();
  await expect(
    admin.getByText("En annen person har denne e-postadressen"),
  ).toBeVisible();
  await expect(admin.getByLabel("E-post (brukernavn)")).toHaveValue(
    "admin.demo@nivaa.invalid",
  );

  // Søket finner personen på navnet etter at adressen er rettet.
  await admin.getByLabel("E-post (brukernavn)").fill(rightEmail);
  await admin.getByLabel("Klubb", { exact: true }).fill("Losby GK");
  await admin.getByRole("button", { name: "Lagre" }).click();
  await expect(admin.getByRole("status")).toContainText(
    `Brukernavnet er nå ${rightEmail}`,
  );
  await admin.goto(`/admin/brukere?q=${rightEmail}`);
  await expect(admin.getByText(`${rightEmail} · Losby GK`)).toBeVisible();

  await person.goto("/logg-inn");
  await person.getByLabel("E-post", { exact: true }).fill(rightEmail);
  await person.getByLabel("Passord", { exact: true }).fill(password);
  await person.getByRole("button", { name: "Logg inn" }).click();
  await expect(person).not.toHaveURL(/logg-inn/);

  await personContext.close();
  await adminContext.close();
});

test("admin moves a participant, and both courses show it", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  const source = "b1020000-0000-0000-0000-000000000001";
  await page.goto(`/admin/courses/${source}`);
  const card = page.locator("article", { hasText: "Mina Eide" });
  await card.locator("summary", { hasText: "Flytt" }).click();
  const targetId = "b1020000-0000-0000-0000-000000000002";
  const targetTitle = "Trener 2 · 2027";
  await card
    .getByRole("button", { name: `Flytt Mina Eide til ${targetTitle}` })
    .click();
  await expect(page.getByText("Deltakeren er flyttet")).toBeVisible();
  await expect(card.getByText("Flyttet", { exact: true })).toBeVisible();
  await expect(card.getByText(`Flyttet til ${targetTitle}`)).toBeVisible();
  await expect(card.getByRole("button", { name: "Gjenåpne" })).toHaveCount(0);

  // Tilbake igjen, så de andre testene møter samme kurs.
  await page.goto(`/admin/courses/${targetId}`);
  await expect(card.getByText(/Flyttet fra Trener 2/)).toBeVisible();
  await card.locator("summary", { hasText: "Flytt" }).click();
  const back = card.locator(`button[value="${source}"]`);
  if (!(await back.isVisible())) {
    await card.locator("summary", { hasText: "Avsluttede kurs" }).click();
  }
  await back.click();
  await expect(page.getByText("Deltakeren er flyttet")).toBeVisible();
  await page.goto(`/admin/courses/${source}`);
  await expect(card.getByText("Aktiv", { exact: true })).toBeAttached();
});

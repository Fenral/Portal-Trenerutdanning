import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("attendance matrix shows cell states for the demo cohort", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  // Oppmøte er en fane under Samlinger, som hos studenten.
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Samlinger", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Samlinger" })
    .getByRole("link", { name: "Oppmøte", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Oppmøte" }),
  ).toBeVisible();

  // Full tilstedeværelse: alle samlinger ført som til stede, krav oppfylt.
  const kariRow = page.getByRole("row", { name: /Kari Ferdig/ });
  await expect(kariRow.getByText("✓ Til stede")).toHaveCount(6);
  await expect(kariRow.getByText("100 %")).toBeVisible();
  await expect(kariRow.getByText("✓ Oppfylt")).toBeVisible();

  // Delvis fravær vises i timer, fullt fravær som fraværende, resten «—».
  const jonasRow = page.getByRole("row", { name: /Jonas/ });
  await expect(jonasRow.getByText("△ 4 t fravær")).toBeVisible();
  await expect(jonasRow.getByText("✕ Fraværende")).toBeVisible();
  await expect(jonasRow.getByText("— Ikke ført")).toHaveCount(4);
  // 25 % fra seed; 21 % når fraværsnotat-testen i samme fil har lagret
  // Samling 1 på nytt med samlingens 7 timer (testene kjører parallelt).
  await expect(jonasRow.getByText(/^(25|21) %$/)).toBeVisible();
  // Kravet kan ikke være oppfylt (eller avgjort) før alle samlinger er ført.
  await expect(jonasRow.getByText("◇ 2 av 6 ført")).toBeVisible();

  // Ingen føring ennå: «— Ikke ført» i alle celler og ingen prosent i totalen.
  const noraRow = page.getByRole("row", { name: /Nora Nordmann/ });
  await expect(noraRow.getByText("— Ikke ført")).toHaveCount(6);
  await expect(noraRow.getByText("—", { exact: true })).toHaveCount(1);
  await expect(noraRow.getByText("Ikke ført")).toHaveCount(7);

  // Radklikk lander på deltakerens detalj.
  await kariRow.getByRole("link", { name: /Kari Ferdig/ }).click();
  await expect(page).toHaveURL(/\/teacher\/participants\//);
  await expect(
    page.getByRole("heading", { level: 1, name: "Kari Ferdig" }),
  ).toBeVisible();
});

test("teacher adds an optional absence note with an extra tap", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/attendance");
  await page.getByRole("link", { name: /Jonas/ }).click();

  const firstSession = page
    .getByRole("article")
    .filter({ hasText: "Samling 1" });
  await expect(
    firstSession.getByLabel("Fravær", { exact: true }),
  ).toBeChecked();
  await expect(firstSession.getByText("△ 4 t fravær")).toBeVisible();

  // Ekstratrykket: «Legg til når» åpner timeplanen for samlingen.
  // Idempotent mot delt demo-data: finnes notatet allerede, står
  // <details> åpen, og et nytt trykk ville lukket den.
  const schedule = firstSession.getByRole("group", {
    name: "Timeplan: marker timene med fravær",
  });
  if (!(await schedule.isVisible())) {
    await firstSession.getByText("Legg til når", { exact: true }).click();
  }
  // Marker de fire første timene (og ingen andre).
  const slots = schedule.getByRole("button");
  const count = await slots.count();
  for (let index = 0; index < count; index += 1) {
    const slot = slots.nth(index);
    const pressed = (await slot.getAttribute("aria-pressed")) === "true";
    if (pressed !== index < 4) await slot.click();
  }
  await expect(firstSession.getByLabel("Timer fravær")).toHaveValue("4");
  // Lagre er av til noe er endret. Står de fire timene allerede lagret (et
  // nytt forsøk mot samme data), er det ingenting å lagre.
  const save = page.getByRole("button", { name: "Lagre oppmøte" });
  if (await save.isEnabled()) {
    await save.click();
    await expect(page.getByText("Oppmøtet er lagret.")).toBeVisible();
  }
  await expect(
    page.getByText(
      /△ 4 t fravær · Når: \d\d–\d\d, \d\d–\d\d, \d\d–\d\d, \d\d–\d\d$/,
    ),
  ).toBeVisible();
});

test("teacher registers a whole session on one phone screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/attendance");

  const picker = page.getByRole("navigation", { name: "Velg samling" });
  await picker.getByRole("link", { name: /^Samling 2/ }).click();
  await expect(page).toHaveURL(/samling=[0-9a-f-]{36}/);
  const registration = page.getByRole("region", { name: /^Samling 2/ });

  // Nora har ikke oppmøte ført: ett trykk på «Fravær» fører hele samlingen.
  const nora = registration
    .getByRole("listitem")
    .filter({ hasText: "Nora Nordmann" });
  await expect(nora.getByText("◇ Ikke registrert")).toBeVisible();
  const absent = nora.getByLabel("Fravær", { exact: true });
  const box = await absent.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await absent.check();
  await expect(nora.getByText("● Ikke lagret")).toBeVisible();
  await expect(nora.getByLabel("Timer fravær")).not.toHaveValue("0");
  await expect(
    registration.getByRole("button", { name: "Lagre oppmøte" }),
  ).toBeEnabled();

  // Ingen sidescroll på telefon; matrisen ruller i sin egen boks.
  const documentWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(documentWidth).toBeLessThanOrEqual(390);

  // Kommende samlinger kan også føres: deltakere kan ha tatt samlingen et
  // annet sted som gikk tidligere (demo: Samling 5, 7. feb 2027).
  await picker.getByRole("link", { name: /^Samling 5/ }).click();
  const upcoming = page.getByRole("region", { name: /^Samling 5/ });
  await expect(upcoming.getByText(/ikke startet/i)).toHaveCount(0);
  await expect(
    upcoming.getByRole("button", { name: "Lagre oppmøte" }),
  ).toBeVisible();
  await expect(
    upcoming.getByLabel("Til stede", { exact: true }).first(),
  ).toBeEnabled();
});

test("/teacher/attendance has no serious accessibility findings", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/attendance");
  await expect(
    page.getByRole("heading", { level: 1, name: "Oppmøte" }),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const seriousFindings = results.violations.filter(
    ({ impact }) => impact === "serious" || impact === "critical",
  );

  expect(seriousFindings).toEqual([]);
});

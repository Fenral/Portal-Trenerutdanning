import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("attendance matrix shows cell states for the demo cohort", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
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
  await expect(jonasRow.getByText("25 %")).toBeVisible();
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
  await expect(firstSession.getByLabel("Registrer fravær")).toBeChecked();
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
  await firstSession
    .getByRole("button", { name: "Lagre oppmøte for Samling 1" })
    .click();

  await expect(page.getByText("Oppmøtet er lagret.")).toBeVisible();
  await expect(
    page.getByText(
      /△ 4 t fravær · Når: \d\d–\d\d, \d\d–\d\d, \d\d–\d\d, \d\d–\d\d$/,
    ),
  ).toBeVisible();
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

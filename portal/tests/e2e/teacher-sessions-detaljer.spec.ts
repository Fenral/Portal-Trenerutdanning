import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("teacher sees schedule, location and files for each session", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/sessions");
  await expect(
    page.getByRole("heading", { level: 1, name: "Samlinger" }),
  ).toBeVisible();

  const sessionOne = page.getByRole("region", {
    exact: true,
    name: "Samling 1",
  });
  await expect(
    sessionOne.getByText(/søn 15\. feb\.( \d{4})? · 09:00–16:00/),
  ).toBeVisible();
  await expect(
    sessionOne.getByText("I forlengelse av fellessamling 1"),
  ).toBeVisible();
  await expect(
    sessionOne.getByRole("heading", { name: "Presentasjoner for kurslærer" }),
  ).toBeVisible();
  await expect(sessionOne.getByText("Undervisningspresentasjon")).toBeVisible();
  await expect(
    sessionOne.getByRole("heading", { name: "Filer delt med deltakerne" }),
  ).toBeVisible();
  await expect(
    sessionOne.getByText("Presentasjon fra Samling 1"),
  ).toBeVisible();

  const sessionTwo = page.getByRole("region", {
    exact: true,
    name: "Samling 2",
  });
  await expect(
    sessionTwo.getByText(/13\.–15\. mars( \d{4})? · 09:00–16:00/),
  ).toBeVisible();
  await expect(sessionTwo.getByText("Sted ikke fastsatt")).toBeVisible();
  await expect(
    sessionTwo.getByText("Ingen filer er publisert til samlingen ennå."),
  ).toBeVisible();

  // Signert nedlasting av lærerpresentasjonen fungerer for kurslæreren.
  const download = await page.request.get(
    "/resources/a2300000-0000-0000-0000-000000000002?download=1",
  );
  expect(download.status()).toBe(200);
  expect(download.headers()["content-disposition"]).toContain("attachment");

  // Axe med åpen oppmøteføring så skjemaet også kontrolleres.
  await sessionOne.getByText("Før oppmøte", { exact: true }).click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("teacher records absence inline from the sessions page", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/sessions");

  const sessionOne = page.getByRole("region", {
    exact: true,
    name: "Samling 1",
  });
  await expect(
    sessionOne.getByText(/✓ Oppmøte ført for 3 av \d+ deltakere/),
  ).toBeVisible();

  await sessionOne.getByText("Før oppmøte", { exact: true }).click();
  const participantRow = sessionOne
    .locator("li")
    .filter({ hasText: "Amalie Solberg" });
  await expect(participantRow.getByText("◇ Ikke registrert")).toBeVisible();

  await participantRow.getByLabel("Registrer fravær").check();
  await participantRow.getByLabel("Timer fravær").fill("2");
  await participantRow
    .getByRole("button", { name: "Lagre oppmøte for Amalie Solberg" })
    .click();

  // Handlingen returnerer til samlingssiden – ikke deltakerprofilen.
  await expect(page).toHaveURL(/\/teacher\/sessions\?notice=attendance-saved/);
  await expect(page.getByText("✓ Oppmøtet er lagret.")).toBeVisible();
  await expect(
    sessionOne.getByText(
      /✓ Oppmøte ført for 4 av \d+ deltakere · 2 med fravær/,
    ),
  ).toBeVisible();
});

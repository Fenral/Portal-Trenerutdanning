import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a student retries only the wrong control question and updates the learning path", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-selma");

  // Hjem er et dashbord; temalista og totalprogresjonen ligger på Pensum.
  const pensum = page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Pensum" });
  await pensum.click();

  // Andre tester bruker også Selma, så tallet sammenlignes med seg selv.
  const progress = page.getByRole("progressbar", {
    name: "Fremdrift i pensum",
  });
  const before = Number(await progress.getAttribute("aria-valuenow"));

  // Prøven åpnes inne i temaet sitt.
  await page
    .getByRole("region", { name: "Temaer" })
    .getByRole("link", { name: /Avslutning/ })
    .click();
  await page.getByRole("link", { name: "Åpne: Kunnskapsprøve" }).click();

  await expect(
    page.getByRole("heading", { name: "Kunnskapsprøve" }),
  ).toBeVisible();
  await page.getByLabel("Køllebladets retning i treffet").check();
  await page
    .getByLabel("Svingbanen går mer mot høyre enn køllebladet peker")
    .check();
  await page.getByLabel("80 prosent").check();
  await page.getByLabel("35 timer").check();
  await page.getByRole("button", { name: "Sjekk svarene" }).click();

  // Bare det som ble feil, tas på nytt.
  await expect(
    page.getByRole("heading", { name: "Prøv dette på nytt" }),
  ).toBeVisible();
  await expect(page.getByRole("group")).toHaveCount(1);
  await page.getByLabel("45 timer").check();
  await page.getByRole("button", { name: "Sjekk svarene" }).click();

  await expect(page.getByRole("heading", { name: "Fullført" })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);

  await page.getByRole("link", { name: "Temaet" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Avslutning" }),
  ).toBeVisible();

  await pensum.click();
  // Bestått prøve skal flytte progresjonen i pensumet.
  await expect
    .poll(async () => Number(await progress.getAttribute("aria-valuenow")))
    .toBeGreaterThan(before);
});

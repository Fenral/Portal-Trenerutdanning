import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a student passes the knowledge test and updates the learning path", async ({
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
    name: "Total progresjon i pensumet",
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
  await page.getByLabel("20 prosent").check();
  await page.getByLabel("80 prosent").check();
  await page.getByLabel("45 timer").check();
  await page.getByRole("button", { name: "Lever svar" }).click();

  await expect(
    page.getByRole("heading", { name: "Prøven er bestått" }),
  ).toBeVisible();
  await expect(page.getByText("5 av 5 poeng")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);

  await page.getByRole("link", { name: "Til temaet" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Avslutning" }),
  ).toBeVisible();

  await pensum.click();
  // Bestått prøve skal flytte progresjonen i pensumet.
  await expect
    .poll(async () => Number(await progress.getAttribute("aria-valuenow")))
    .toBeGreaterThan(before);
});

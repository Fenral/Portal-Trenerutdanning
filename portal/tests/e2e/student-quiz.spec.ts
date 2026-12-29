import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a student retries only the wrong control question and updates the learning path", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-selma");

  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Læringsløp" })
    .click();

  // Andre tester bruker også Selma, så tallet sammenlignes med seg selv.
  const pensum = page.locator("#krav-pensum summary").first();
  // Er alt pensum gjort, står det «Fullført» i stedet for tallet.
  const completed = async () => {
    const count = (await pensum.innerText()).match(/(\d+) av \d+/);
    return count ? Number(count[1]) : Infinity;
  };
  const before = await completed();

  // Prøven åpnes inne i temaet sitt.
  await pensum.click();
  const theme = page
    .getByRole("list", { name: "Temaer" })
    .locator("details", { hasText: "Avslutning" });
  // Er prøven neste steg, er temaet alt åpent.
  if ((await theme.getAttribute("open")) === null) {
    await theme.locator("summary").click();
  }
  await theme.getByRole("link", { name: "Start: Kunnskapsprøve" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Kunnskapsprøve" }),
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

  // Tilbake til Læringsløp med temaet åpent, og prøven teller i pensumet.
  await page
    .getByRole("main")
    .getByRole("link", { name: "Læringsløp" })
    .click();
  await expect(theme).toHaveAttribute("open", "");
  await expect.poll(completed).toBeGreaterThan(before);
});

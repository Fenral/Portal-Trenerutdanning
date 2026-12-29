import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("student sees one next action and an exact reason for a locked test", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=student");

  await expect(page).toHaveURL(/\/student$/);
  // Hjem er et dashbord; temalista og totalprogresjonen ligger på Pensum.
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Pensum" })
    .click();
  const themes = page.getByRole("region", { name: "Temaer" });
  await expect(themes).toBeVisible();
  // Andre tester fullfører steg for samme demostudent, så tallet er ikke
  // fast: det skal være underveis, verken 0 eller 100.
  await expect(
    page.getByRole("progressbar", { name: "Fremdrift i pensum" }),
  ).toHaveAttribute("aria-valuenow", /^[1-9]\d?$/);
  await expect(
    page.getByRole("link", {
      name: "Fortsett aktiviteten: Ballfluktslover og balltreff",
    }),
  ).toBeVisible();
  // Ferdige temaer har haken; den leses opp som «Fullført».
  await expect(
    themes.getByRole("link", { name: /^Fullført / }).first(),
  ).toBeVisible();

  // Temaene ligger først; den låste prøven finnes inne i sitt tema, med
  // begrunnelsen ved siden av.
  await themes.getByRole("link", { name: /Avslutning/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Avslutning" }),
  ).toBeVisible();
  await expect(
    page.getByText("Fullfør Ballfluktslover og balltreff først"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Åpne: Kunnskapsprøve" }).click();
  await expect(
    page.getByRole("heading", { name: "Kunnskapsprøve" }),
  ).toBeVisible();
  await expect(
    page.getByText("Fullfør Ballfluktslover og balltreff først"),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("learning path and lesson stay usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=student");
  // Hjem er et dashbord; temalista og totalprogresjonen ligger på Pensum.
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Pensum" })
    .click();

  await expect(page.getByRole("region", { name: "Temaer" })).toBeVisible();
  await page
    .getByRole("link", {
      name: "Fortsett aktiviteten: Ballfluktslover og balltreff",
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Ballfluktslover og balltreff" }),
  ).toBeVisible();
  await expect(page.getByTitle("Fagvideo fra TrackMan")).toBeVisible();

  const documentWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(documentWidth).toBeLessThanOrEqual(390);

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("studentens startside med varsler og planstatus består axe", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Selma ligger bak planen, så både varselflaten og planstatusen rendres.
  await page.goto("/test-login?as=student-selma");
  await expect(page).toHaveURL(/\/student$/);
  // Hvor langt bak hun ligger avhenger av dagens dato mot de faste
  // demodatoene; begge statusene rendrer den samme flaten. Diplomtesten gir
  // Selma et diplom, og kjører den først, gratulerer Hjem henne i stedet.
  await expect(
    page
      .getByRole("main")
      .getByText(/^(Litt bak|Må følges opp|Gratulerer, Selma)$/)
      .first(),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

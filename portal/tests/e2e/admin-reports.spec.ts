import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("administrator downloads the generated NIF workbook", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/reports");

  await expect(
    page.getByRole("heading", { name: "Trener 2", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Rapporter" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Rapportene ligger ett lag inn, på kurset.
  await page
    .getByRole("region", { name: "Trener 2" })
    .getByRole("listitem")
    .getByRole("link")
    .last()
    .click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Last ned NIF-rapport" }).last().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^nif-rapport-.+-\d{4}\.xlsx$/);
  const downloadPath = await download.path();
  if (!downloadPath) throw new Error("NIF report download path missing");
  const bytes = await readFile(downloadPath);
  expect(bytes.subarray(0, 2).toString()).toBe("PK");

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("administrator downloads course reports as Excel and PDF", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/reports");

  await expect(
    page.getByRole("heading", { name: "Trener 3", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("region", { name: "Trener 3" })
    .getByRole("listitem")
    .getByRole("link")
    .last()
    .click();
  const excelDownloadPromise = page.waitForEvent("download");
  await page
    .getByRole("link", { name: /Kursstatus og progresjon for .* som Excel/ })
    .last()
    .click();
  const excelDownload = await excelDownloadPromise;
  expect(excelDownload.suggestedFilename()).toMatch(
    /^course-progress-[a-z0-9-]+\.xlsx$/,
  );
  const excelPath = await excelDownload.path();
  if (!excelPath) throw new Error("Course report download path missing");
  expect((await readFile(excelPath)).subarray(0, 2).toString()).toBe("PK");

  const pdfDownloadPromise = page.waitForEvent("download");
  await page
    .getByRole("link", { name: /Oppmøte for .* som PDF/ })
    .last()
    .click();
  const pdfDownload = await pdfDownloadPromise;
  expect(pdfDownload.suggestedFilename()).toMatch(
    /^attendance-[a-z0-9-]+\.pdf$/,
  );
  const pdfPath = await pdfDownload.path();
  if (!pdfPath) throw new Error("Course report download path missing");
  expect((await readFile(pdfPath)).subarray(0, 5).toString()).toBe("%PDF-");
});

test("administrator opens a Trener 1 course and takes out statistics", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/reports");

  const trainerOne = page.getByRole("region", { name: "Trener 1" });
  await trainerOne.getByRole("link", { name: /Oslo GK/ }).click();
  await expect(page.getByRole("heading", { name: "Oslo GK" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Oppmøte for .*Oslo GK som Excel/ }),
  ).toBeVisible();

  await page.goto("/admin/reports");
  await trainerOne.getByRole("button", { name: /^Statistikk/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Statistikk" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Trener 1", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/Alle \d+ kurs/)).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Totalt" })).toBeVisible();

  await page.goto("/admin/reports");
  await trainerOne.getByLabel("Velg Oslo GK til statistikk").check();
  await trainerOne.getByLabel("Velg Fana GK til statistikk").check();
  await trainerOne.getByRole("button", { name: /^Statistikk/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Statistikk" }),
  ).toBeVisible();
  await expect(page.getByText(/2 av \d+ kurs/)).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("link", { name: "Last ned statistikken som Excel" })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(
    "statistikk-trener-1-2026-2-kurs.xlsx",
  );

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("administrator lager årsrapporten fra Rapporter med ett trykk", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/reports");

  const annual = page.getByRole("region", { name: "Årsrapport" });
  // Seeden har alle tre nivåene bare i 2026. Året i dag er forvalgt, og et år
  // uten alle nivåene får nivået i filnavnet.
  await annual.getByRole("combobox", { name: "År" }).selectOption("2026");
  const downloadPromise = page.waitForEvent("download");
  await annual.getByRole("button", { name: /^Last ned/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("arsrapport-2026.xlsx");
  const downloadPath = await download.path();
  if (!downloadPath) throw new Error("Annual report download path missing");
  const bytes = await readFile(downloadPath);
  expect(bytes.subarray(0, 2).toString()).toBe("PK");

  // Innholdet kan velges, men ligger ett trykk inn.
  await expect(annual.getByLabel("Hver pensumdel")).toBeHidden();
  await annual.getByText("Innhold", { exact: true }).click();
  await expect(annual.getByLabel("Oppmøtelister til NIF")).toBeChecked();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

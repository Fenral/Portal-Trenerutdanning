import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("teacher filters and sorts the participant table and opens the profile", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await page.goto("/teacher/participants");

  const rows = page.locator("tbody tr");

  // Statusfilteret viser bare rader merket «Må følges opp».
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  const onlyFollowUp = page.getByRole("button", { name: /^Må følges opp \(/ });
  await onlyFollowUp.click();
  const levels = await rows
    .locator("[data-level]")
    .evaluateAll((signals) =>
      signals.map((signal) => signal.getAttribute("data-level")),
    );
  expect(levels.length).toBeGreaterThan(0);
  expect(levels.every((level) => level === "followUp")).toBe(true);
  await onlyFollowUp.click();

  await page.getByLabel("Vis modul").selectOption({ label: "Golfteknikk" });
  await page.getByRole("button", { name: "Golfteknikk", exact: true }).click();
  await expect(
    page.getByRole("columnheader", { name: "Golfteknikk" }),
  ).toHaveAttribute("aria-sort", "ascending");
  const ascendingProgress = await rows.evaluateAll((items) =>
    items.map((row) => Number(row.getAttribute("data-sort-percentage"))),
  );
  expect(ascendingProgress).toEqual(
    [...ascendingProgress].sort((a, b) => a - b),
  );

  // Hele raden åpner sidefeltet, Escape lukker det.
  const panel = page.getByRole("complementary", { name: "Valgt deltaker" });
  await rows
    .filter({ hasText: "Kari Ferdig" })
    .getByRole("cell")
    .nth(2)
    .click();
  await expect(
    panel.getByRole("heading", { name: "Kari Ferdig" }),
  ).toBeFocused();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  await page.getByRole("button", { name: "Kari Ferdig", exact: true }).click();
  await panel.getByRole("link", { name: "Profil" }).click();
  // Sidefeltet har samme navn som overskrift, så vent på selve profilsiden.
  await expect(page).toHaveURL(/\/teacher\/participants\/[0-9a-f-]{36}/, {
    timeout: 15_000,
  });

  await expect(
    page.getByRole("heading", { name: "Kari Ferdig" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Læringsløp" })).toBeVisible();
  await page.locator("main summary").filter({ hasText: "Pensum" }).click();
  await expect(page.getByText("Ballfluktslover og balltreff")).toBeVisible();

  await page.goto("/teacher/participants");
  await page.getByRole("button", { name: /^Trond/ }).click();
  await panel.getByRole("link", { name: "Profil" }).click();
  await page.getByRole("button", { name: "Påminnelse" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Påminnelsen er lagt i utsendingskøen",
    { timeout: 15_000 },
  );
});

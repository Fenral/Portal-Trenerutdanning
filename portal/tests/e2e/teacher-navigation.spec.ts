import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Samme punkter og rekkefølge som studentens meny; Deltakere står sist.
const menuItems = [
  { label: "Hjem", heading: "Krever din handling" },
  { label: "Studieplan", heading: "Studieplan" },
  { label: "Pensum", heading: "Pensum" },
  { label: "Samlinger", heading: "Samlinger" },
  { label: "Praksis", heading: "Praksis til oppfølging" },
  { label: "Eksamen", heading: "Eksamen og praksis" },
  { label: "Meldinger", heading: "Meldinger" },
  { label: "Deltakere", heading: "Deltakere" },
] as const;

test("teacher menu mirrors the student menu", async ({ page }) => {
  await page.goto("/test-login?as=teacher-t3");
  const labels = await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .first()
    .getByRole("link")
    .allInnerTexts();
  expect(labels.map((label) => label.trim())).toEqual([
    "Hjem",
    "Studieplan",
    "Pensum",
    "Samlinger",
    "Praksis",
    "Eksamen",
    "Tavle",
    "Meldinger",
    "Deltakere",
  ]);
});

test("teacher menu navigates to every workspace", async ({ page }) => {
  await page.goto("/test-login?as=teacher-t3");

  const navigation = page.getByRole("navigation", { name: "Hovedmeny" });

  for (const item of menuItems) {
    await navigation
      .getByRole("link", { name: item.label, exact: true })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: item.heading }),
    ).toBeVisible();
  }
});

for (const path of [
  "/teacher/sessions",
  "/teacher/course",
  "/teacher/studieplan",
]) {
  test(`${path} has no serious accessibility findings`, async ({ page }) => {
    await page.goto("/test-login?as=teacher-t3");
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    const seriousFindings = results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    );

    expect(seriousFindings).toEqual([]);
  });
}

test("students are not authorized for any teacher workspace", async ({
  page,
}) => {
  await page.goto("/test-login?as=student");

  for (const path of [
    "/teacher",
    "/teacher/course",
    "/teacher/studieplan",
    "/teacher/sessions",
    "/teacher/practice",
    "/teacher/participants",
    "/teacher/attendance",
  ]) {
    const response = await page.goto(path);

    expect(response?.status(), path).toBe(404);
  }
});

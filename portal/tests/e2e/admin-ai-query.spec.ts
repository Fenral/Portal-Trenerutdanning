import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("administrator runs an objective question and gets a read-only answer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/insights/ai-query");

  await expect(page.getByRole("heading", { name: "Innsikt" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Innsikt" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.getByRole("button", { name: "Fullført", exact: true }).click();

  await expect(
    page.getByRole("heading", { name: /Hvor mange har fullført/ }),
  ).toBeVisible();
  await page.locator("summary", { hasText: "Om svaret" }).click();
  await expect(page.getByText("Definisjon:", { exact: true })).toBeVisible();
  await expect(page.getByText(/Antall fullført/)).toBeVisible();
  await expect(
    page.getByText("Antall deltakere", { exact: true }),
  ).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("course teacher gets 404 on the direct AI query URL", async ({ page }) => {
  await page.goto("/test-login?as=teacher");
  const response = await page.goto("/admin/insights/ai-query");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Innsikt" })).toHaveCount(0);
});

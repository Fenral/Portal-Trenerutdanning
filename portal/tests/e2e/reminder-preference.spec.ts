import { expect, test } from "@playwright/test";

test("e-mail reminders are on by default and can be turned off under Hjelp", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=student");
  await page.goto("/student");
  await expect(page.getByRole("heading", { name: "Nytt" })).toBeVisible();
  await expect(page.getByText("E-post før frister og samlinger?")).toHaveCount(
    0,
  );

  await page.goto("/student/hjelp#varsler");
  const settings = page.getByRole("region", { name: "Påminnelser på e-post" });
  await expect(settings).toContainText("På:");
  await settings.getByRole("button", { name: "Skru av" }).click();
  await expect(settings).toContainText("Av:");
  await settings.getByRole("button", { name: "Skru på" }).click();
  await expect(settings.getByRole("button", { name: "Skru av" })).toBeVisible();
});

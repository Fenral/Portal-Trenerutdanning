import { expect, test } from "@playwright/test";

test("student chooses e-mail reminders on Hjem and changes it under Hjelp", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=student");
  await page.goto("/student");
  const prompt = page.getByRole("region", {
    name: "E-post før frister og samlinger?",
  });
  await prompt.getByRole("button", { name: "Nei" }).click();
  await expect(prompt).toHaveCount(0);

  await page.goto("/student/hjelp#varsler");
  const settings = page.getByRole("region", { name: "Påminnelser på e-post" });
  await expect(settings).toContainText("Av");
  await settings.getByRole("button", { name: "Skru på" }).click();
  await expect(settings.getByRole("button", { name: "Skru av" })).toBeVisible();
});

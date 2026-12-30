import { expect, test } from "@playwright/test";

// I testmodus kommer ikke velkomsttilbudet av seg selv (det ville lagt seg
// over alle de andre testene). Rundturen åpnes derfor fra «Rundtur».

test("kurslærer går gjennom rundturen og kan åpne den igjen", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-t3");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const launcher = page.getByRole("button", { name: "Rundtur" });
  await launcher.click();

  const guide = page.getByRole("dialog");
  await expect(guide).toContainText("Steg 1 av 5");
  await expect(guide.getByRole("heading")).toHaveText("Det som venter på deg");
  await expect(guide.getByRole("button", { name: "Neste" })).toBeFocused();

  // Piltastene blar også.
  await page.keyboard.press("ArrowRight");
  await expect(guide).toContainText("Steg 2 av 5");
  await guide.getByRole("button", { name: "Tilbake" }).click();
  await expect(guide).toContainText("Steg 1 av 5");

  for (let step = 1; step < 5; step += 1) {
    await guide.getByRole("button", { name: "Neste" }).click();
  }
  await expect(guide.getByRole("heading")).toHaveText("Rundturen ligger her");
  await guide.getByRole("button", { name: "Ferdig" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test("Esc avslutter rundturen for deltakeren", async ({ page }) => {
  await page.goto("/test-login?as=student-selma");
  await page.getByRole("button", { name: "Rundtur" }).click();

  const guide = page.getByRole("dialog");
  await expect(guide.getByRole("heading")).toHaveText("Start på Hjem");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("administrator får sin egen rundtur", async ({ page }) => {
  await page.goto("/test-login?as=admin");
  await page.getByRole("button", { name: "Rundtur" }).click();

  const guide = page.getByRole("dialog");
  await expect(guide.getByRole("heading")).toHaveText("Oversikten");
  await guide.getByRole("button", { name: "Hopp over" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("hjelpesiden nås fra menyen og starter rundturen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/test-login?as=teacher-t3");
  await page.getByRole("link", { name: "Hjelp", exact: true }).click();
  await expect(page).toHaveURL(/\/teacher\/hjelp$/);
  await expect(
    page.getByRole("heading", { name: "Hjelp for kurslærere", level: 1 }),
  ).toBeVisible();

  // Siden viser spørsmålene; svaret åpnes med ett klikk.
  await expect(page.locator("#oppmote")).toBeHidden();
  await page.getByRole("heading", { name: "Føre oppmøte" }).click();
  await expect(page.locator("#oppmote")).toBeVisible();

  await page.getByRole("button", { name: "Start rundturen" }).click();
  await expect(page.getByRole("dialog")).toContainText("Steg 1 av 5");
});

test("admin finner hjelp i «Mer» på mobil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=admin");
  await page.getByRole("button", { name: "Mer" }).click();
  await page.getByRole("link", { name: "Hjelp", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/hjelp$/);
});

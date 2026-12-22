import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("student finds session files and shared course files", async ({
  page,
}) => {
  await page.goto("/test-login?as=student");
  await expect(page).toHaveURL(/\/student$/);

  await page.getByRole("link", { name: "Samlinger", exact: true }).click();
  await expect(page).toHaveURL(/\/student\/sessions(\?kurs=[0-9a-f-]+)?$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Samlinger" }),
  ).toBeVisible();

  // Oversikten er én knapp per samling; filene ligger på samlingens side.
  const sessionLink = (title: string) =>
    page
      .getByRole("navigation", { name: "Samlingene i kurset" })
      .getByRole("link", { name: new RegExp(`^${title}(?!\\d)`) });

  for (const title of [
    "Samling 1",
    "Samling 2",
    "Samling 3",
    "Samling 4",
    "Samling 5",
    "Samling 6",
  ]) {
    await expect(sessionLink(title)).toBeVisible();
  }

  await sessionLink("Samling 2").click();
  await expect(page).toHaveURL(/\/student\/sessions\/[0-9a-f-]+/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Samling 2" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Program" }).getByText("Kommer"),
  ).toBeVisible();

  // Pila mellom samlingene går til forrige samling.
  await page
    .getByRole("navigation", { name: "Andre samlinger" })
    .getByRole("link", { name: /Forrige/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Samling 1" }),
  ).toBeVisible();
  const sessionOneFiles = page.getByRole("main");
  await expect(
    sessionOneFiles.getByText("Presentasjon fra Samling 1"),
  ).toBeVisible();
  await expect(
    sessionOneFiles.getByRole("link", { name: "Last ned" }).first(),
  ).toBeVisible();

  // Lærerfiler lekker ikke til studenten selv om de er koblet til samlingen.
  await expect(page.getByText("Undervisningspresentasjon")).toHaveCount(0);

  await page.getByRole("link", { name: "Alle samlinger" }).click();
  await page
    .getByRole("navigation", { name: "Samlingene i kurset" })
    .getByRole("link", { name: /^Felles filer/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Felles filer" }),
  ).toBeVisible();
  await expect(page.getByText("Pensum som PDF")).toBeVisible();
  await expect(page.getByText("Observasjonsskjema")).toBeVisible();

  const download = await page.request.get(
    "/resources/a2300000-0000-0000-0000-000000000004?download=1",
  );
  expect(download.status()).toBe(200);
  expect(download.headers()["content-disposition"]).toContain("attachment");

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
});

test("editor moves a shared file to a session and back", async ({
  browser,
}) => {
  const adminPage = await browser.newPage();
  await adminPage.goto("/test-login?as=admin");
  await adminPage.goto("/editor/content");
  await adminPage
    .getByRole("link")
    .filter({ hasText: "Ballfluktslover og balltreff" })
    .click();

  const resourceCard = adminPage
    .locator("details")
    .filter({ hasText: "Observasjonsskjema" })
    .first();
  await resourceCard.locator("summary").first().click();
  await resourceCard.getByLabel("Samling").selectOption({ label: "Samling 2" });
  await resourceCard.getByRole("button", { name: "Lagre" }).click();
  await expect(adminPage.getByText(/Samlingsvalget er lagret/)).toBeVisible();

  const studentPage = await browser.newPage();
  await studentPage.goto("/test-login?as=student");
  await studentPage.goto("/student/sessions");
  const studentList = studentPage.getByRole("navigation", {
    name: "Samlingene i kurset",
  });
  const sharedHref = await studentList
    .getByRole("link", { name: /^Felles filer/ })
    .getAttribute("href");
  await studentList.getByRole("link", { name: /^Samling 2(?!\d)/ }).click();
  await expect(
    studentPage.getByRole("main").getByText("Observasjonsskjema"),
  ).toBeVisible();
  await studentPage.goto(sharedHref ?? "/student/sessions/felles");
  const shared = studentPage.getByRole("main");
  await expect(shared.getByText("Observasjonsskjema")).toHaveCount(0);

  // Tilbakestill til felles filer så seed-tilstanden består. Raden er lukket
  // igjen etter lagringen.
  await resourceCard.locator("summary").first().click();
  await resourceCard
    .getByLabel("Samling")
    .selectOption({ label: "Felles for kurset" });
  await resourceCard.getByRole("button", { name: "Lagre" }).click();
  await expect(adminPage.getByText(/Samlingsvalget er lagret/)).toBeVisible();

  // Kvitteringen fra første lagring står fortsatt på skjermen, så den sier
  // ikke at den andre er ferdig: last studentsiden til fila er tilbake.
  await expect(async () => {
    await studentPage.reload();
    await expect(shared.getByText("Observasjonsskjema")).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 20_000 });

  await adminPage.close();
  await studentPage.close();
});

test("timeline session click lands on the session page", async ({ page }) => {
  await page.goto("/test-login?as=student");
  // Tidslinja ligger på fanen «Hele løpet» i Studieplan, ikke på Hjem.
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .getByRole("link", { name: "Studieplan" })
    .click();
  await page
    .getByRole("navigation", { name: "Studieplan" })
    .getByRole("link", { name: "Hele løpet" })
    .click();
  await page
    .getByRole("link", { name: /Samling 1/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/student\/sessions\/[0-9a-f-]+/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Samling 1" }),
  ).toBeVisible();
});

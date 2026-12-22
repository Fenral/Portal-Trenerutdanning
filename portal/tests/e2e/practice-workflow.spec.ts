import { expect, test } from "@playwright/test";

test("student logs 45 hours and teacher approves the practice", async ({
  page,
}) => {
  await page.goto("/test-login?as=student");
  await page.getByRole("link", { name: "Praksis", exact: true }).click();

  // exact: «Din registrerte praksis» og «Legg til praksistimer» treffer også
  // et delvis navn. Før gikk testen gjennom fordi Hjem hadde en modul-
  // overskrift «Praksis» som ble funnet før navigeringen var ferdig.
  await expect(
    page.getByRole("heading", { name: "Praksis", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("18 av 45 timer", { exact: true })).toBeVisible();
  await page.getByLabel("Dato").fill("2026-08-30");
  await page.getByLabel("Type praksis").selectOption("delivery");
  await page.getByLabel("Timer").fill("27");
  await page.getByLabel("Minutter").fill("0");
  await page
    .getByLabel("Beskrivelse")
    .fill("Gjennomførte treningsøkter med juniorgruppen.");
  await page.getByRole("button", { name: "Lagre" }).click();

  await expect(page.getByText("45 av 45 timer", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Til godkjenning" }),
  ).toBeVisible();

  await page.goto("/test-login?as=teacher-t3");
  await page.getByRole("link", { name: "Praksis", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Praksis", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Nora Nordmann Hele praksisen/ })
    .click();
  await page
    .getByLabel("Kommentar")
    .fill("Timelisten er kontrollert og godkjent.");
  await page.getByRole("button", { name: "Godkjenn" }).click();
  await expect(page.getByRole("status")).toHaveText("Godkjent manuelt");

  await page.goto("/test-login?as=student");
  await page.getByRole("link", { name: "Praksis", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Godkjent", exact: true }),
  ).toBeVisible();
});

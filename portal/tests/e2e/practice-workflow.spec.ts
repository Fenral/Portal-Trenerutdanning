import { expect, test } from "@playwright/test";

import { sendPracticeToMentor } from "./helpers/mentor";

test("the student sends the practice, and the mentor decides", async ({
  browser,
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

  // Mentoren svarer uten å være innlogget, i sin egen nettleser.
  const mentorContext = await browser.newContext();
  const mentor = await mentorContext.newPage();

  await test.step("the mentor says no, with a reason", async () => {
    await mentor.goto(await sendPracticeToMentor(page, "Kari Mentor"));
    await expect(
      mentor.getByRole("heading", { name: "Praksisen til Nora Nordmann" }),
    ).toBeVisible();
    await mentor.getByRole("button", { name: "Jeg godkjenner ikke" }).click();
    await expect(mentor.getByText(/Skriv hva som mangler/)).toBeVisible();
    await mentor.getByLabel("Kommentar").fill("Juniorgruppen var 25 timer.");
    await mentor.getByRole("button", { name: "Jeg godkjenner ikke" }).click();
    await expect(mentor.getByRole("status")).toContainText("Takk!");
    await expect(mentor.getByRole("button")).toHaveCount(0);

    await page.goto("/student/practice");
    await expect(
      page.getByText(/Ikke godkjent av kontaktperson Kari Mentor/),
    ).toBeVisible();
    await expect(page.getByText("Juniorgruppen var 25 timer.")).toBeVisible();
  });

  await test.step("the student sends again, and the mentor approves", async () => {
    await mentor.goto(await sendPracticeToMentor(page, "Kari Mentor"));
    await expect(mentor.getByText("Juniorgruppen var 25 timer.")).toBeVisible();
    await mentor
      .getByRole("button", { name: "Jeg godkjenner", exact: true })
      .click();
    await expect(mentor.getByRole("status")).toContainText("godkjent");

    await page.goto("/student/practice");
    await expect(
      page.getByText(/Godkjent av kontaktperson Kari Mentor/),
    ).toBeVisible();
  });

  await test.step("the teacher follows along but does not decide", async () => {
    await page.goto("/test-login?as=teacher-t3");
    await page.getByRole("link", { name: "Praksis", exact: true }).click();
    const row = page.getByRole("row", { name: /Nora Nordmann/ });
    await expect(row).toContainText("Kari Mentor");
    await expect(row).toContainText("Godkjent");
    await row.getByRole("link").click();
    await expect(
      page.getByRole("heading", { name: "Nora Nordmann" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "kari.mentor@example.invalid" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /odkjenn/ })).toHaveCount(0);
  });

  await test.step("the administrator can set it back", async () => {
    await page.goto("/test-login?as=admin");
    await page.goto(
      "/admin/courses/b1030000-0000-0000-0000-000000000001/praksis",
    );
    await page.getByRole("link", { name: "Nora Nordmann" }).click();
    await page.getByText("Sett tilbake").click();
    await page.getByLabel("Kommentar").fill("Mentoren tok kontakt.");
    await page.getByRole("button", { name: "Underkjenn" }).click();
    await expect(page.getByRole("status")).toContainText("ikke godkjent");
    // Mentoren har svart nei; administrator kan også godkjenne selv.
    await page.getByText("Avgjør selv").click();
    await page.getByRole("button", { name: "Godkjenn", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("er godkjent");
  });

  await mentorContext.close();
});

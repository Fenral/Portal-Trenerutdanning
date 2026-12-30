import { expect, type Page } from "@playwright/test";

/**
 * Deltakeren står på Praksis med alt ferdig: fører opp mentoren om hen
 * mangler, og sender. Gir adressen til mentorens side. Uten e-post viser demoen
 * den på siden; ellers ser deltakeren den aldri.
 */
export async function sendPracticeToMentor(
  page: Page,
  mentorName: string,
): Promise<string> {
  const panel = page.locator('[data-guide="kontaktperson"]');
  const add = panel.getByRole("button", { name: "Legg til kontaktperson" });
  const send = page.getByRole("button", {
    name: "Send praksisen til kontaktpersonen",
  });
  await expect(send).toBeVisible();
  if (await add.isVisible()) {
    await add.click();
    await panel.getByLabel("Navn").fill(mentorName);
    await panel
      .getByLabel("E-post")
      .fill(`${mentorName.toLowerCase().replaceAll(" ", ".")}@example.invalid`);
    await panel.getByRole("button", { name: "Lagre" }).click();
    await expect(
      panel.getByRole("link", { name: /@example\.invalid/ }),
    ).toBeVisible();
  }
  await send.click();
  await expect(
    page.getByRole("heading", { name: "Hos kontaktperson" }),
  ).toBeVisible();
  const href = await page
    .getByRole("link", { name: "åpne kontaktpersonens side" })
    .getAttribute("href");
  expect(href).toContain("/kontaktperson/");
  return new URL(href ?? "").pathname;
}

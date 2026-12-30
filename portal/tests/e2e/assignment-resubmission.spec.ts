import { expect, test } from "@playwright/test";

const assignmentTitle = "Planlegg en inkluderende golføkt";
const courseRunId = "b1030000-0000-0000-0000-000000000001";
const activityId = "a3200000-0000-0000-0000-000000000007";
const pdfBytes = Buffer.from("%PDF-1.4\n% demo assignment\n");

test("student improves an assignment after teacher feedback", async ({
  page,
}) => {
  // Fem innlogginger, og testen går først mot en dev-server som kompilerer
  // hver rute ved første treff. 30 s holder ikke på en treg CI-maskin, og et
  // nytt forsøk starter med den første innleveringen alt sendt.
  test.slow();
  await page.goto("/test-login?as=student-selma");
  // Innleveringene ligger under Eksamen; Pensum har bare det som skal leses.
  const menu = page.getByRole("navigation", { name: "Hovedmeny" });
  await menu.getByRole("link", { name: "Læringsløp" }).click();
  await page.locator("#krav-pensum summary").first().click();
  const themes = page.getByRole("list", { name: "Temaer" });
  await expect(themes).toBeVisible();
  await expect(themes.getByText(/Innlevering|Praksis/)).toHaveCount(0);
  await menu.getByRole("link", { name: "Eksamen" }).click();
  await page.getByRole("link", { name: assignmentTitle }).click();

  await page.getByLabel("Dokument").setInputFiles({
    name: "forste-versjon.pdf",
    mimeType: "application/pdf",
    buffer: pdfBytes,
  });
  await page.locator("summary", { hasText: "Merknad" }).click();
  await page.getByLabel("Merknad").fill("Første versjon");
  await page.getByRole("button", { name: "Send inn" }).click();
  await expect(
    page.getByRole("heading", { name: "Sendt til vurdering" }),
  ).toBeVisible();

  // Kurslæreren ser innleveringen, men vurderer den ikke.
  await page.goto("/test-login?as=teacher-t3");
  await page.goto(`/teacher/eksamen?kurs=${courseRunId}`);
  await page
    .getByRole("link", { name: `Åpne ${assignmentTitle} fra Selma Dahl` })
    .click();
  await expect(page.getByText("Venter på vurdering.")).toBeVisible();
  await expect(page.getByLabel("Tilbakemelding")).toHaveCount(0);

  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${courseRunId}/eksamen`);
  await page
    .getByRole("link", { name: /^Selma Dahl .*Planlegg en inkluderende golf/ })
    .click();
  await page
    .getByLabel("Tilbakemelding")
    .fill("Beskriv tydeligere hvordan økten tilpasses utøverne.");
  await page.getByText(/^Neste forsøk/).click();
  await page.getByLabel("Ny frist", { exact: true }).fill("2027-03-01T23:59");
  await page
    .getByLabel("Begrunnelse")
    .fill("Tid til å utbedre tilbakemeldingen");
  await page.getByRole("button", { name: "Ikke bestått" }).click();
  // Vedtaket sender administrator videre til neste innlevering i køen (LÆR-05).
  await expect(page.getByText(/Dette er neste i køen/)).toBeVisible();

  await page.goto("/test-login?as=student-selma");
  await page.goto(`/student/assignments/${activityId}`);
  await expect(
    page.getByText("Beskriv tydeligere hvordan økten tilpasses utøverne."),
  ).toBeVisible();
  await expect(page.getByText("Versjon 1", { exact: true })).toBeVisible();
  await page.getByLabel("Dokument").setInputFiles({
    name: "utbedret-versjon.pdf",
    mimeType: "application/pdf",
    buffer: pdfBytes,
  });
  await page.locator("summary", { hasText: "Merknad" }).click();
  await page.getByLabel("Merknad").fill("Utbedret etter tilbakemelding");
  await page.getByRole("button", { name: "Send inn" }).click();
  await expect(page.getByText("Versjon 2", { exact: true })).toBeVisible();

  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${courseRunId}/eksamen`);
  await page
    .getByRole("link", { name: /^Selma Dahl .*Planlegg en inkluderende golf/ })
    .click();
  // Administrator ser den nyeste PDF-en rett på siden; nedlastingen står ved siden
  // av. Den eldre versjonen er lukket og lastes ikke før den åpnes.
  await expect(
    page.getByTitle("Innlevert PDF: utbedret-versjon.pdf"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Last ned utbedret-versjon.pdf" }),
  ).toBeVisible();
  await expect(
    page.getByTitle("Innlevert PDF: forste-versjon.pdf"),
  ).toBeHidden();
  await page.getByText("forste-versjon.pdf", { exact: true }).click();
  await expect(
    page.getByTitle("Innlevert PDF: forste-versjon.pdf"),
  ).toBeVisible();
  await page.getByLabel("Tilbakemelding").fill("Godkjent etter utbedring.");
  await page.getByRole("button", { name: "Bestått", exact: true }).click();
  await expect(
    page.getByText(/Dette er neste i køen|Alt er vurdert/),
  ).toBeVisible();

  // STU-08: studenten ser samme vedtak på både liste og detaljside.
  await page.goto("/test-login?as=student-selma");
  await page.goto(`/student/assignments/${activityId}`);
  await expect(
    page.getByText("Bestått", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/student/assignments");
  await expect(
    page.getByText("Bestått", { exact: true }).first(),
  ).toBeVisible();
});

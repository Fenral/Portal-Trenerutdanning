import { expect, test } from "@playwright/test";

const course = "b1030000-0000-0000-0000-000000000001";

test("admin approves and rejects a participant's requirements", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${course}`);
  await page.getByRole("link", { name: "Line Aasen" }).click();
  await expect(page.getByRole("heading", { name: "Line Aasen" })).toBeVisible();

  // Oppmøtet er under 80 %, men administrator kan overstyre.
  await page.locator("summary", { hasText: "Godkjenn oppmøte" }).click();
  await page.getByLabel("Begrunnelse").first().fill("Tok det igjen i Bergen");
  await page.getByRole("button", { name: "Godkjenn", exact: true }).click();
  await expect(page.getByText(/godkjent: Tok det igjen/)).toBeVisible();
  await page
    .getByRole("button", { name: "Fjern godkjenning av oppmøte" })
    .click();
  await expect(page.getByText(/godkjent: Tok det igjen/)).toHaveCount(0);

  // Pensum: hele temaet med ett trykk, og tilbake med begrunnelse.
  await page.getByRole("button", { name: "Godkjenn Golfteknikk" }).click();
  await expect(page.getByText("Godkjent.", { exact: true })).toBeVisible();
  await page.locator("summary", { hasText: "Underkjenn Golfteknikk" }).click();
  await page
    .locator("details[open]")
    .getByLabel("Begrunnelse")
    .fill("Må tas på nytt");
  await page.getByRole("button", { name: "Underkjenn", exact: true }).click();
  await expect(page.getByText(/^Underkjent\./)).toBeVisible();
});

test("admin sends one message to several courses", async ({ page }) => {
  const title = `Felles beskjed ${Date.now()}`;
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/beskjed?kurs=${course}`);
  await page.getByLabel(/2027 · Elverum/).check();
  await page.getByLabel("Tittel").fill(title);
  await page.getByLabel("Tekst").fill("Gjelder begge kursene.");
  await page.getByRole("button", { name: "Send til 2 kurs" }).click();
  await expect(page).toHaveURL(/sendt=2/);
  for (const id of [course, "b1020000-0000-0000-0000-000000000002"]) {
    await page.goto(`/admin/courses/${id}/tavle`);
    await expect(page.getByText(title).first()).toBeVisible();
  }
});

test("admin takes out the completion report and the archive", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/reports/fullforing?niva=T3");
  await expect(
    page.getByRole("columnheader", { name: /Golfteknikk/ }),
  ).toBeVisible();
  for (const [url, trigger] of [
    ["/admin/reports/fullforing?niva=T3", "Excel"],
    ["/admin/deltakere?sok=kari", "Excel"],
  ] as const) {
    await page.goto(url);
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: trigger }).click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  }
  await expect(page.getByRole("link", { name: "Kari Ferdig" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Eva Lunde" })).toHaveCount(0);
});

test("admin reminds one participant, then everyone missing something", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${course}`);
  await page.getByRole("link", { name: "Line Aasen" }).click();
  const remind = page.getByRole("button", { name: "Send påminnelse" });
  await remind.click();
  await expect(page.getByText("Påminnelsen er på vei.")).toBeVisible();
  await remind.click();
  await expect(page.getByText(/alt fått en påminnelse i dag/)).toBeVisible();

  await page.goto("/admin/reports/fullforing?niva=T3");
  await page.locator("summary", { hasText: "Påminnelse" }).click();
  await remind.click();
  await expect(page.getByText(/Påminnelsen er på vei til \d+/)).toBeVisible();
  await page.goto("/admin/reports/fullforing?niva=T3");
  await page.locator("summary", { hasText: "Påminnelse" }).click();
  await remind.click();
  await expect(
    page.getByText("Alle har alt fått en påminnelse i dag."),
  ).toBeVisible();
});

test("a teacher cannot open the administrator pages", async ({ page }) => {
  await page.goto("/test-login?as=teacher");
  for (const path of [
    "/admin/beskjed",
    "/admin/epost",
    "/admin/reports/fullforing",
  ]) {
    await page.goto(path);
    await expect(page.locator("body")).toContainText(/404|finnes ikke/i);
  }
  for (const path of ["/api/reports/arkiv", "/api/reports/fullforing"]) {
    expect((await page.request.get(path)).status()).toBe(404);
  }
});

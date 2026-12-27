import { expect, test } from "@playwright/test";

const COURSE = "b1020000-0000-0000-0000-000000000002";
const SESSIONS_URL = `/admin/courses/${COURSE}/samlinger`;

test("admin adds, moves and cancels a session, and the board tells participants", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto(`/admin/courses/${COURSE}`);
  await page.getByRole("link", { name: "Samlinger", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${SESSIONS_URL}$`));

  await page.getByText("Legg til samling").click();
  const addForm = page
    .locator("details", { hasText: "Legg til samling" })
    .last();
  await addForm.getByLabel("Tittel").fill("Ekstra samling");
  await addForm.getByLabel("Fra", { exact: true }).fill("2089-06-03");
  await addForm.getByLabel("Sted").fill("Losby GK");
  await addForm.getByRole("button", { name: "Legg til" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Samlingen er lagt til, og deltakerne har fått beskjed",
  );

  const row = page.getByRole("listitem").filter({ hasText: "Ekstra samling" });
  await row.getByText("Ekstra samling").first().click();
  await row.getByLabel("Fra", { exact: true }).fill("2089-06-10");
  await expect(row.getByLabel("Til", { exact: true })).toHaveValue(
    "2089-06-10",
  );
  await row.getByLabel("Til kl.").fill("08:00");
  await row.getByRole("button", { name: "Lagre" }).click();
  await expect(row.getByRole("alert")).toContainText("slutter før den starter");
  await row.getByLabel("Til kl.").fill("15:00");
  await row.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByRole("status")).toContainText("Samlingen er lagret");
  await expect(row.locator("summary").first()).toContainText("10. juni 2089");

  await row.getByText("Ekstra samling").first().click();
  await row.locator("summary", { hasText: "Avlys" }).click();
  await row.getByLabel("Beskjed til deltakerne").fill("For få påmeldte.");
  await row.getByRole("button", { name: "Avlys samlingen" }).click();
  await expect(page.getByRole("status")).toContainText("Samlingen er avlyst");
  await expect(row).toHaveCount(0);

  await page.goto(`/admin/courses/${COURSE}/tavle`);
  await expect(page.getByText("Avlyst: Ekstra samling").first()).toBeVisible();
  await expect(page.getByText("Ny tid: Ekstra samling").first()).toBeVisible();
});

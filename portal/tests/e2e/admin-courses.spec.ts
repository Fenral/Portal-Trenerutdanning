import { expect, test } from "@playwright/test";

test("administrator sees collapsible T1 and the two-year T3 plan", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await expect(page).toHaveURL(/\/admin\/courses$/);
  await expect(
    page.getByRole("heading", { name: "Kurs", exact: true, level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByText("TRENERUTDANNING", { exact: true }),
  ).toBeVisible();
  const primaryNavigation = page.getByRole("navigation", {
    name: "Hovedmeny",
  });
  await expect(primaryNavigation).toBeVisible();
  await expect(
    primaryNavigation.getByRole("link", { name: "Kurs", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  const t1Group = page.getByTestId("t1-course-group");
  const osloCourse = t1Group.getByRole("heading", {
    name: "Oslo GK",
    exact: true,
  });
  await expect(t1Group.getByText("Trener 1 · 9 kurssteder")).toBeVisible();
  // ADM-08: T1-lista står åpen ved landing, og summary slår den sammen igjen.
  await expect(osloCourse).toBeVisible();
  await t1Group.locator("summary").click();
  await expect(osloCourse).not.toBeVisible();
  await t1Group.locator("summary").click();
  await expect(osloCourse).toBeVisible();
  await expect(
    t1Group.getByText("Ungdomsdriven · valgfri", { exact: true }).first(),
  ).toBeVisible();

  const t3Group = page.getByTestId("t3-course-group");
  await expect(t3Group.getByText("2026–2027", { exact: true })).toBeVisible();
  await expect(t3Group.getByText("6 samlinger", { exact: true })).toBeVisible();
  await expect(t3Group.getByText("19.–21. mars 2027")).toBeVisible();

  await page.getByRole("link", { name: "Opprett kurs", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/courses\/new$/);
  await expect(
    page.getByRole("heading", { name: "Nytt kurs", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Kursleder")).toBeVisible();

  // Samlinger legges til og fjernes; standardantallet følger trinnet.
  const removeButtons = page.getByRole("button", { name: /^Fjern/ });
  await expect(removeButtons).toHaveCount(3);
  await page.locator("#course-level").selectOption("T3");
  await expect(removeButtons).toHaveCount(6);
  await page.getByRole("button", { name: "Legg til samling" }).click();
  await expect(removeButtons).toHaveCount(7);
  await removeButtons.last().click();
  await expect(removeButtons).toHaveCount(6);

  // Kursåret settes fra startdatoen, ikke et eget felt som kan si noe annet.
  await page.getByLabel("Kurset starter").fill("2027-02-14");
  await expect(page.getByText("2027–2028", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Navn på kurset")).toHaveValue(
    "Trener 3 · 2027–2028",
  );
});

test("administrator duplicates a course as next season", async ({ page }) => {
  await page.goto("/test-login?as=admin");
  await expect(page).toHaveURL(/\/admin\/courses$/);
  // Trener 1 · Oslo GK i demodataene starter fredag 29. mai 2026.
  await page.goto("/admin/courses/b1010000-0000-0000-0000-000000000002");
  await page.getByRole("link", { name: "Dupliser som neste sesong" }).click();
  await expect(page).toHaveURL(/\/admin\/courses\/new\?fra=/);
  await expect(
    page.getByRole("heading", { name: "Neste sesong av kurset" }),
  ).toBeVisible();
  await expect(page.locator("#course-level")).toHaveValue("T1");
  await expect(page.locator("#course-location")).toHaveValue("Oslo GK");
  // Samme ukedag ett år fram: fredag 28. mai 2027.
  await expect(page.getByLabel("Kurset starter")).toHaveValue("2027-05-28");
});

test("administrator navigation stays usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test-login?as=admin");

  const primaryNavigation = page.getByRole("navigation", {
    name: "Hovedmeny",
  });
  await expect(primaryNavigation).toBeVisible();
  await expect(
    primaryNavigation.getByRole("link", { name: "Kurs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Kurs", exact: true, level: 1 }),
  ).toBeVisible();

  const documentWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(documentWidth).toBeLessThanOrEqual(390);
});

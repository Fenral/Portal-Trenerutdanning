import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Kursvelgeren «Mine kurs» (B1–B6). Demodata: Marius Kvale har to aktive kurs,
 * Nora Nordmann har ett, Petter Uten Kurs har ingen, Kari Ferdig har et
 * fullført med diplom, og Tove Tokurs er lærer på to gjennomføringer.
 */

async function expectNoSeriousAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    ),
  ).toEqual([]);
}

test("B1: student med to aktive kurs møter velgeren og «Fortsett» lander i riktig kurs", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");

  // B2-invarianten fra motsatt kant: mer enn ett kurs ⇒ velgeren, ingen løkke.
  await expect(page).toHaveURL(/\/student\/courses$/);
  // Overskriften navngir siden (WCAG 2.4.6); hilsenen står i ingressen.
  await expect(
    page.getByRole("heading", { level: 1, name: "Mine kurs" }),
  ).toBeVisible();
  await expect(page.getByText(/^Hei, Marius\./)).toBeVisible();

  const firstCourse = "Trener 1 · Fana GK";
  const secondCourse = "Trener 2 · 2027";
  await expect(page.getByRole("heading", { name: firstCourse })).toBeVisible();
  await expect(page.getByRole("heading", { name: secondCourse })).toBeVisible();

  // Kurstype og periode per kort.
  await expect(page.getByText("Trener 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Fana GK · 24. apr.–13. sep.")).toBeVisible();
  // «Neste samling» avhenger av dagens dato mot faste demodatoer og dekkes av
  // enhetstestene (my-courses, my-courses-view); her holder kurstype og periode.

  // Kullene må skilles fra hverandre: en regresjon som lander «Fortsett» på
  // FEIL kurs passerte tidligere, fordi mønsteret matcher begge kursene
  // og skallet skrev kursnavnet uansett hvilken side man sto på.
  const firstHref = await page
    .getByRole("link", { name: `Fortsett i ${firstCourse}` })
    .getAttribute("href");
  const secondHref = await page
    .getByRole("link", { name: `Fortsett i ${secondCourse}` })
    .getAttribute("href");
  // «Fortsett» går til Hjem-dashbordet for det valgte kurset.
  expect(firstHref).toMatch(/^\/student\?kurs=[0-9a-f-]+$/);
  expect(secondHref).toMatch(/^\/student\?kurs=[0-9a-f-]+$/);
  expect(secondHref).not.toBe(firstHref);

  await page.getByRole("link", { name: `Fortsett i ${secondCourse}` }).click();
  // Ruten kompileres først ved første treff i dev; gi den litt slingringsmonn.
  await expect
    .poll(
      () => {
        const url = new URL(page.url());
        return url.pathname + url.search;
      },
      { timeout: 30_000 },
    )
    .toBe(secondHref);

  // Skallet er sti-avledet: sidefeltets kurskontekst må navngi kurset vi
  // faktisk landet i, ikke «nyeste kull i basen».
  // Kursbytteren lister de andre kursene som lenker; det aktive står i
  // overskriften (summary).
  const activeCourse = page.locator("aside").first().locator("summary");
  await expect(activeCourse).toContainText(secondCourse);
  await expect(activeCourse).not.toContainText(firstCourse);
});

test("B1b: kursvalget følger med til innleveringer, praksis og studieløpet", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");
  await expect(page).toHaveURL(/\/student\/courses$/);

  const firstCourse = "Trener 1 · Fana GK";
  const firstHref = await page
    .getByRole("link", { name: `Fortsett i ${firstCourse}` })
    .getAttribute("href");
  // Kortet åpner kursets Hjem (/student?kurs=…); kursvalget ligger over Hjem.
  const courseRunId = new URL(firstHref!, "http://x").searchParams.get("kurs");
  expect(courseRunId).toBeTruthy();

  await page.getByRole("link", { name: `Fortsett i ${firstCourse}` }).click();
  // Et kurs uten publisert løp sendes videre til kursets egen side.
  await expect
    .poll(() => page.url(), { timeout: 30_000 })
    .toContain(courseRunId!);

  // Uten kurs-scope i URL-en plukket loaderen en vilkårlig av påmeldingene,
  // og det andre kursets innleveringer var ikke nåbare i det hele tatt.
  const submissions = page
    .getByRole("navigation")
    .getByRole("link", { name: "Innleveringer" });
  await expect(submissions).toHaveAttribute(
    "href",
    `/student/assignments?kurs=${courseRunId}`,
  );

  await submissions.click();
  await expect
    .poll(() => new URL(page.url()).pathname + new URL(page.url()).search, {
      timeout: 30_000,
    })
    .toBe(`/student/assignments?kurs=${courseRunId}`);
  const sidebar = page.locator("aside").first();
  await expect(sidebar.getByText(firstCourse).first()).toBeVisible();
});

test("B2: student med ett aktivt kurs går rett inn og finner «Mine kurs» i menyen", async ({
  page,
}) => {
  await page.goto("/test-login?as=student");

  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByRole("heading", { name: "Haster" })).toBeVisible();

  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Mine kurs" })
    .click();
  await expect(page).toHaveURL(/\/student\/courses$/);
  await expect(page.getByText(/^Hei, Nora\./)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Trener 3 · 2026–2027" }),
  ).toBeVisible();

  // Velgeren skal aldri sende deg videre — det ville blitt en løkke.
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/student\/courses$/);
});

test("B3: student uten kurs får en forklarende tomtilstand uten e-postløfte", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-uten-kurs");

  await expect(page).toHaveURL(/\/student\/courses$/);
  await expect(
    page.getByRole("heading", { name: "Du er ikke tatt opp på noe kurs ennå" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /kurs@golfforbundet\.no/ }),
  ).toBeVisible();
  // STU-05: ingen flate skal love e-post før utsendelsen faktisk skjer.
  await expect(page.getByText(/får e-post/i)).toHaveCount(0);

  await expectNoSeriousAxeViolations(page);
});

test("B4: fullført kurs vises med status og lenke til diplomet", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-fullfort");

  await expect(page).toHaveURL(/\/student\/courses$/);
  await expect(page.getByText("Fullførte kurs")).toBeVisible();
  await expect(page.getByText(/Diplomnr\. NGF-/)).toBeVisible();

  await page
    .getByRole("link", { name: "Se diplomet for Trener 3 · 2026–2027" })
    .click();
  await expect(page).toHaveURL(/\/student\/certificates$/);
});

test("B5: kurslærer med to gjennomføringer kan bytte kurs fra sin egen velger", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-two");
  await page.goto("/teacher/courses");

  // Egen identitet, ikke en tilfeldig deltaker læreren har leserett på.
  await expect(page.getByText("Tove Tokurs")).toBeVisible();
  await expect(page.getByText("Vises nå")).toBeVisible();

  await page
    .getByRole("button", { name: "Bytt til dette kurset: Trener 2 · 2026" })
    .click();
  await expect(page).toHaveURL(/\/teacher$/);

  await page.goto("/teacher/courses");
  await expect(
    page.getByRole("button", {
      name: "Bytt til dette kurset: Trener 2 · 2027",
    }),
  ).toBeVisible();
});

test("B6: kursvelgeren består axe og har ingen sidescroll på 390 px", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");
  await expect(page).toHaveURL(/\/student\/courses$/);
  await expectNoSeriousAxeViolations(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Mine kurs" }),
  ).toBeVisible();
  const documentWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(documentWidth).toBeLessThanOrEqual(390);
  await expectNoSeriousAxeViolations(page);
});

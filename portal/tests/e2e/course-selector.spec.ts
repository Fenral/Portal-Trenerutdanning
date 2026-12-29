import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Kursvalget (B0) og siden «Mine kurs» (B1–B6). Studenter med flere kurs
 * lander på Hjem for standardkurset og bytter i kursvalget øverst i menyen;
 * «Mine kurs» står ikke lenger i menyen, men siden finnes fortsatt for
 * tomtilstand og fullførte kurs. Demodata: Marius Kvale har to aktive kurs,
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

test("B0: student med to aktive kurs lander på Hjem og bytter kurs i menyen", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");

  // Mer enn ett kurs ⇒ Hjem for standardkurset, med kurset i URL-en.
  await expect
    .poll(() => new URL(page.url()).pathname + new URL(page.url()).search, {
      timeout: 30_000,
    })
    .toMatch(/^\/student\?kurs=[0-9a-f-]+$/);

  const chooser = page.getByRole("navigation", { name: "Kursvalg" });
  await expect(
    chooser.getByRole("link", { name: "Trener 1 · Fana GK" }),
  ).toBeVisible();
  await expect(
    chooser.getByRole("link", { name: "Trener 2 · 2027" }),
  ).toBeVisible();
  // «Mine kurs» står ikke lenger i menyen. (Et kurs uten publisert løp kan
  // lande på kursets egen side, som selv lenker tilbake dit; det er innhold.)
  await expect(
    page.locator("aside").first().getByRole("link", { name: "Mine kurs" }),
  ).toHaveCount(0);

  // Et kurs uten publisert løp sendes videre til kursets egen side. Vent til
  // siden er ferdig, ellers er det omdirigeringen og ikke klikket som bytter.
  await expect(page.locator("#main-content h1")).toBeVisible();
  const firstUrl = page.url();
  const other = chooser.locator("a:not([aria-current])").first();
  const otherTitle = (await other.textContent())?.trim() ?? "";
  const otherHref = await other.getAttribute("href");
  // Fra Hjem blir byttet stående på Hjem; fra kursets egen side (kurs uten
  // publisert løp) går det til det andre kursets Læringsløp.
  expect(otherHref).toMatch(/^\/student(\/studieplan)?\?kurs=[0-9a-f-]+$/);
  await other.click();
  await expect.poll(() => page.url(), { timeout: 30_000 }).not.toBe(firstUrl);
  // Kurset vi trykket på er nå markert som valgt.
  await expect(chooser.locator('a[aria-current="true"]')).toHaveText(
    otherTitle,
  );
});

test("B1: «Mine kurs» viser begge kursene og «Fortsett» lander i riktig kurs", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");
  await page.goto("/student/courses");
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

  // Kurstype og periode per kort. Demomenyen har også et valg «Trener 1».
  await expect(
    page.getByRole("main").getByText("Trener 1", { exact: true }),
  ).toBeVisible();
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

  // Skallet er sti-avledet: kursvalget må markere kurset vi faktisk landet
  // i, ikke «nyeste kull i basen».
  const activeCourse = page
    .getByRole("navigation", { name: "Kursvalg" })
    .locator('a[aria-current="true"]');
  await expect(activeCourse).toHaveText(secondCourse);
});

test("B1b: kursvalget følger med til innleveringer, praksis og studieløpet", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");
  await page.goto("/student/courses");
  await expect(page).toHaveURL(/\/student\/courses$/);

  // Trener 1 har ingen eksamen og dermed ikke menypunktet; bruk Trener 2.
  const firstCourse = "Trener 2 · 2027";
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
    .getByRole("link", { name: "Eksamen" });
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

test("B2: student med ett aktivt kurs går rett inn, uten kursvalg i menyen", async ({
  page,
}) => {
  await page.goto("/test-login?as=student");

  await expect(page).toHaveURL(/\/student$/);
  await expect(
    page.getByRole("heading", { name: /^(Haster|Neste steg)$/ }),
  ).toBeVisible();
  // Læringsløpet på Hjem: hver rad er lenken til kravet.
  const progress = page.getByRole("region", { name: "Læringsløp" });
  await expect(progress.getByRole("link", { name: /^Pensum / })).toBeVisible();
  await expect(
    progress.getByRole("link", { name: /^Samlinger \d+ av \d+$/ }),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Kursvalg" })).toHaveCount(
    0,
  );

  await page.goto("/student/courses");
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

  // Uten aktive kurs åpner Hjem det fullførte kurset, med gratulasjon og
  // diplom (Sivert 20.12.2026).
  await expect(page).toHaveURL(/\/student\?kurs=/);
  await expect(
    page.getByRole("heading", { name: /^Gratulerer, / }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Last ned" })).toBeVisible();

  await page.goto("/student/courses");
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
  await expect(page.getByText("Valgt", { exact: true })).toBeVisible();

  await page
    .getByRole("link", { name: "Bytt til dette kurset: Trener 2 · 2026" })
    .click();
  await expect(page).toHaveURL(
    /\/teacher\?kurs=b1020000-0000-0000-0000-000000000001$/,
  );

  // Kursvalget i menyen viser og bærer valgt kurs videre.
  const chooser = page.getByRole("navigation", { name: "Kursvalg" });
  await expect(
    chooser.getByRole("link", { name: "Trener 2 · 2026" }),
  ).toHaveAttribute("aria-current", "true");
  await page
    .getByRole("navigation", { name: "Hovedmeny" })
    .first()
    .getByRole("link", { name: "Samlinger", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Samlinger" })
    .getByRole("link", { name: "Oppmøte", exact: true })
    .click();
  await expect(page).toHaveURL(
    /\/teacher\/attendance\?kurs=b1020000-0000-0000-0000-000000000001/,
  );

  // Bytte i kursvalget beholder siden.
  await chooser.getByRole("link", { name: "Trener 2 · 2027" }).click();
  await expect(page).toHaveURL(
    /\/teacher\/attendance\?kurs=b1020000-0000-0000-0000-000000000002$/,
  );
  await expect(
    chooser.getByRole("link", { name: "Trener 2 · 2027" }),
  ).toHaveAttribute("aria-current", "true");
});

test("B5: kurslærer uten ?kurs= får kurset med nærmeste samling", async ({
  page,
}) => {
  await page.goto("/test-login?as=teacher-two");
  await page.goto("/teacher/sessions");
  // Trener 2 · 2026 er avsluttet; Trener 2 · 2027 har neste samling. Siden
  // viser standardkurset uten å sende videre, og menyen sier det samme.
  await expect(page).toHaveURL(/\/teacher\/sessions$/);
  await expect(
    page
      .getByRole("navigation", { name: "Kursvalg" })
      .getByRole("link", { name: "Trener 2 · 2027" }),
  ).toHaveAttribute("aria-current", "true");
  // Lenkene videre bærer kurset med seg.
  await expect(
    page
      .getByRole("navigation", { name: "Hovedmeny" })
      .first()
      .getByRole("link", { name: "Samlinger", exact: true }),
  ).toHaveAttribute(
    "href",
    "/teacher/sessions?kurs=b1020000-0000-0000-0000-000000000002",
  );
});

test("B6: kursvelgeren består axe og har ingen sidescroll på 390 px", async ({
  page,
}) => {
  await page.goto("/test-login?as=student-marius");
  await page.goto("/student/courses");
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

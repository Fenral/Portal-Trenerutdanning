import { describe, expect, it } from "vitest";

import { planCheckinImport } from "@/features/import/checkin-plan";

const header = ["Fornavn", "Etternavn", "E-post", "Klubb", "Fødselsår"];

const existing = [
  {
    email: "kari@klubb.no",
    displayName: "Kari Nordmann",
    clubName: "Losby GK",
    birthYear: 1990,
    enrolled: true,
  },
];

describe("planCheckinImport", () => {
  it("markerer en ukjent deltaker som ny", () => {
    const plan = planCheckinImport(
      [header, ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"]],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
    expect(plan.counts.ny).toBe(1);
  });

  it("markerer identisk rad som uendret", () => {
    const plan = planCheckinImport(
      [header, ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", "1990"]],
      existing,
    );

    expect(plan.rows[0].status).toBe("uendret");
  });

  it("markerer endret felt som oppdater", () => {
    const plan = planCheckinImport(
      [header, ["Kari", "Nordmann", "kari@klubb.no", "Oslo GK", "1990"]],
      existing,
    );

    expect(plan.rows[0].status).toBe("oppdater");
    expect(plan.rows[0].changes).toContain("klubb");
  });

  it("markerer likt navn i samme klubb med ny e-post som mulig duplikat", () => {
    const plan = planCheckinImport(
      [header, ["Kari", "Nordmann", "kari.n@annen.no", "Losby GK", "1990"]],
      existing,
    );

    expect(plan.rows[0].status).toBe("mulig_duplikat");
  });

  it("avviser rad med ugyldig e-post, uten å stoppe resten", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Feil", "Person", "ikke-en-epost", "Oslo GK", "1985"],
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("avvist");
    expect(plan.rows[0].reason).toMatch(/e-post/i);
    expect(plan.rows[1].status).toBe("ny");
  });

  it("melder ingen på to kurs samtidig, og sier hvilket kurs det gjelder", () => {
    const person = { ...existing[0], enrolled: false, onCourse: false };
    const row = ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", "1990"];

    const busy = planCheckinImport(
      [header, row],
      [{ ...person, otherCourse: "Trener 2 · 2027" }],
    );
    expect(busy.rows[0].status).toBe("avvist");
    expect(busy.rows[0].reason).toContain("Trener 2 · 2027");

    const free = planCheckinImport([header, row], [person]);
    expect(free.rows[0].status).toBe("oppdater");
  });

  it("avviser rad uten navn", () => {
    const plan = planCheckinImport(
      [header, ["", "", "tom@klubb.no", "Oslo GK", "1985"]],
      [],
    );

    expect(plan.rows[0].status).toBe("avvist");
  });

  it("leser ikke en ukjent kolonne, men sier hvilken det er", () => {
    const plan = planCheckinImport(
      [
        [...header, "Hemmelig kolonne"],
        ["Ola", "Hansen", "o@klubb.no", "GK", "1985", "hemmelig verdi"],
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
    expect(plan.unreadColumns).toEqual(["Hemmelig kolonne"]);
    expect(JSON.stringify(plan)).not.toContain("hemmelig verdi");
  });

  it("avviser fil uten de påkrevde kolonnene", () => {
    expect(() =>
      planCheckinImport(
        [
          ["Fornavn", "Klubb"],
          ["Ola", "GK"],
        ],
        [],
      ),
    ).toThrowError(/mangler/i);
  });

  it("er idempotent: samme fil to ganger gir null endringer andre gang", () => {
    const rows = [
      header,
      ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
      ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", "1990"],
    ];

    const first = planCheckinImport(rows, existing);
    expect(first.counts.ny + first.counts.oppdater).toBeGreaterThan(0);

    // Slik basen ser ut etter at første kjøring er utført.
    const afterApply = first.rows
      .filter((row) => row.person)
      .map((row) => ({ ...row.person!, enrolled: true }));

    const second = planCheckinImport(rows, afterApply);
    expect(second.counts.ny).toBe(0);
    expect(second.counts.oppdater).toBe(0);
    expect(second.counts.uendret).toBe(2);
  });

  it("avviser senere rad med samme e-post i filen — også når dataene strider", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
        ["Per", "Olsen", "ola@klubb.no", "Borre GK", "1979"],
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
    expect(plan.rows[1].status).toBe("avvist");
    expect(plan.rows[1].reason).toMatch(/rad 2/i);
    expect(plan.counts.ny).toBe(1);
  });

  it("avviser identisk gjentatt rad i samme fil, så bare én skrives", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
      ],
      [],
    );

    expect(plan.counts.ny).toBe(1);
    expect(plan.rows[1].status).toBe("avvist");
  });

  it("markerer likt navn og klubb med ulik e-post INNEN filen som mulig duplikat", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
        ["Ola", "Hansen", "ola.hansen@annen.no", "Oslo GK", "1985"],
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
    expect(plan.rows[1].status).toBe("mulig_duplikat");
    expect(plan.rows[1].reason).toMatch(/rad 2/i);
  });

  it("lover ikke påmeldingsendring lagringen aldri gjør", () => {
    // commit_checkin_import oppretter bare MANGLENDE påmeldinger; en trukket
    // deltaker gjenåpnes ikke. Da skal ikke forhåndsvisningen si «oppdater».
    const plan = planCheckinImport(
      [header, ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", "1990"]],
      [{ ...existing[0], enrolled: false }],
    );

    expect(plan.rows[0].status).toBe("uendret");
    expect(plan.rows[0].changes).not.toContain("påmelding");
    expect(plan.rows[0].reason).toMatch(/påmelding/i);
  });

  it("markerer profil som finnes globalt, men ikke på kurset, som oppdater", () => {
    // Lagringen matcher globalt på e-post og oppretter påmeldingen — «ny»
    // ville lovet en ny profil, «uendret» ville skjult at noe skrives.
    const plan = planCheckinImport(
      [header, ["Kari", "Nordmann", "kari@klubb.no", "Bergen GK", "1990"]],
      [{ ...existing[0], enrolled: false, onCourse: false }],
    );

    expect(plan.rows[0].status).toBe("oppdater");
    expect(plan.rows[0].changes).toContain("klubb");
    expect(plan.rows[0].reason).toMatch(/meldes på kurset/i);
  });

  it("ignorerer fødselsår utenfor 1900–2100 med synlig anmerkning", () => {
    // Excel-datoserienummer (31048) ville ellers veltet hele committen på
    // profiles_birth_year_range.
    const plan = planCheckinImport(
      [header, ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "31048"]],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
    expect(plan.rows[0].person?.birthYear).toBeNull();
    expect(plan.rows[0].reason).toMatch(/fødselsår/i);
  });

  it("avviser navn utenfor databasens lengdegrenser", () => {
    const plan = planCheckinImport(
      [
        header,
        ["A", "", "kort@klubb.no", "Oslo GK", "1985"],
        ["X".repeat(121), "", "lang@klubb.no", "Oslo GK", "1985"],
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("avvist");
    expect(plan.rows[1].status).toBe("avvist");
  });

  it("ignorerer tomme rader nederst i arket", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
        ["", "", "", "", ""],
      ],
      [],
    );

    expect(plan.rows).toHaveLength(1);
  });
});

describe("planCheckinImport med Checkins deltakereksport", () => {
  // Kolonnene slik Checkin eksporterer dem (Trener 1, desember 2026).
  // Alle personer her er oppdiktet.
  const checkinHeader = [
    "Ordre",
    "Navn",
    "Fakturamottaker",
    "Stillingstittel",
    "Bedrift/organisasjon",
    "Telefon",
    "E-post",
    "Kjønn",
    "Billett",
    "Påmeldt",
    "Billett – Venteliste",
  ];

  function checkinRow(
    name: string,
    email: string,
    club: string,
    gender: string,
    waitlist = "",
  ): string[] {
    return [
      "100001",
      name,
      "Testklubben GK",
      "",
      club,
      "99999999",
      email,
      gender,
      "",
      "46000",
      waitlist,
    ];
  }

  it("godtar originaleksporten og leser klubb og kjønn", () => {
    const plan = planCheckinImport(
      [
        checkinHeader,
        checkinRow("Ola Testesen", "ola@eksempel.invalid", "Losby GK", "Mann"),
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
    expect(plan.rows[0].person?.clubName).toBe("Losby GK");
    expect(plan.rows[0].person?.gender).toBe("Mann");
  });

  it("tar med dem som står på venteliste", () => {
    const plan = planCheckinImport(
      [
        checkinHeader,
        checkinRow(
          "Kari Prøvesen",
          "kari@eksempel.invalid",
          "Hof",
          "Kvinne",
          "Ja",
        ),
      ],
      [],
    );

    expect(plan.rows[0].status).toBe("ny");
  });

  it("melder endret kjønn som oppdatering", () => {
    const plan = planCheckinImport(
      [
        checkinHeader,
        checkinRow("Kari Nordmann", "kari@klubb.no", "Losby GK", "Kvinne"),
      ],
      [{ ...existing[0], gender: null, phone: "+47 999 99 999" }],
    );

    expect(plan.rows[0].status).toBe("oppdater");
    expect(plan.rows[0].changes).toEqual(["kjønn"]);
  });

  it("leser alle kolonnene den kjenner, uten å nevne dem den hopper over", () => {
    const plan = planCheckinImport(
      [checkinHeader, checkinRow("Ola T", "ola@eksempel.invalid", "Hof", "")],
      [],
    );
    expect(plan.unreadColumns).toEqual([]);
    expect(plan.missingPhoneColumn).toBe(false);
  });

  it("henter fødselsår fra en fødselsdato", () => {
    const plan = planCheckinImport(
      [
        ["Navn", "E-post", "Bedrift/organisasjon", "Fødselsdato"],
        ["Ola Testesen", "ola@eksempel.invalid", "Hof", "24.12.1990"],
        ["Per Testesen", "per@eksempel.invalid", "Hof", "33232"],
      ],
      [],
    );

    expect(plan.rows[0].person?.birthYear).toBe(1990);
    expect(plan.rows[1].person?.birthYear).toBe(1990);
  });
});

describe("kontaktpersonen for praksisen i påmeldingslista", () => {
  const mentorHeader = [...header, "Mentor", "E-post mentor"];
  const row = (mentor: string, email: string) => [
    "Kari",
    "Nordmann",
    "kari@klubb.no",
    "Losby GK",
    "1990",
    mentor,
    email,
  ];

  it("leser navn og e-post", () => {
    const [planned] = planCheckinImport(
      [mentorHeader, row("Per  Mentor", "Per@Klubb.no")],
      [],
    ).rows;
    expect(planned.status).toBe("ny");
    expect(planned.person?.mentorName).toBe("Per Mentor");
    expect(planned.person?.mentorEmail).toBe("per@klubb.no");
    expect(planned.reason).toBeNull();
  });

  it.each([
    ["Kontaktperson praksis", "Kontaktperson praksis e-post"],
    ["Kontaktperson praksis", "E-post kontaktperson praksis"],
    ["Veileder", "E-post veileder"],
  ])("leser «%s» som den som godkjenner praksisen", (name, email) => {
    const [planned] = planCheckinImport(
      [[...header, name, email], row("Per Lie", "per@klubb.no")],
      [],
    ).rows;
    expect(planned.person?.mentorName).toBe("Per Lie");
    expect(planned.person?.mentorEmail).toBe("per@klubb.no");
  });

  it("holder klubbkontakten og kontaktpersonen i praksisen fra hverandre", () => {
    const [planned] = planCheckinImport(
      [
        [
          ...header,
          "Kontaktperson praksis",
          "Kontaktperson praksis e-post",
          "Kontaktperson",
          "Kontaktperson e-post",
        ],
        [...row("Per Lie", "per@klubb.no"), "Klara Moe", "klara@klubb.no"],
      ],
      [],
    ).rows;
    expect(planned.person).toMatchObject({
      mentorName: "Per Lie",
      mentorEmail: "per@klubb.no",
      contactName: "Klara Moe",
      contactEmail: "klara@klubb.no",
    });
  });

  it("melder på deltakeren selv om mentoren mangler eller er feil", () => {
    const reasonFor = (mentor: string, email: string) => {
      const [planned] = planCheckinImport(
        [mentorHeader, row(mentor, email)],
        [],
      ).rows;
      expect(planned.status).toBe("ny");
      expect(planned.person?.mentorEmail).toBeNull();
      return planned.reason;
    };
    expect(reasonFor("", "")).toBe("Kontaktperson mangler.");
    expect(reasonFor("Per Mentor", "")).toBe("Kontaktpersonen mangler e-post.");
    expect(reasonFor("Per Mentor", "per(at)klubb")).toContain("Ugyldig e-post");
    expect(reasonFor("Per Mentor", "kari@klubb.no")).toContain(
      "samme e-post som deltakeren",
    );
    expect(reasonFor("", "per@klubb.no")).toContain("mangler navn");
  });

  it("er idempotent, og viser når mentoren endres", () => {
    const known = [
      {
        ...existing[0],
        mentorName: "Per Mentor",
        mentorEmail: "per@klubb.no",
      },
    ];
    const planFor = (mentor: string, email: string) =>
      planCheckinImport([mentorHeader, row(mentor, email)], known).rows[0];
    expect(planFor("Per Mentor", "per@klubb.no").status).toBe("uendret");
    // Uten e-post i fila beholdes adressen som er registrert.
    expect(planFor("Per Mentor", "")).toMatchObject({
      status: "uendret",
      reason: null,
    });
    expect(planFor("", "")).toMatchObject({ status: "uendret", reason: null });
    expect(planFor("Siri Mentor", "siri@klubb.no")).toMatchObject({
      status: "oppdater",
      changes: ["kontaktperson"],
    });
  });

  it("flagger rad uten e-post, men tar med de andre", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Uten", "Epost", "", "Oslo GK", "1985"],
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
      ],
      [],
    );
    expect(plan.rows[0]).toMatchObject({
      status: "avvist",
      problem: "email",
      name: "Uten Epost",
    });
    expect(plan.rows[0].reason).toMatch(/Mangler e-post/);
    expect(plan.rows[1].status).toBe("ny");
  });

  it("flagger skrivefeil i e-posten og samme navn med to adresser", () => {
    const plan = planCheckinImport(
      [
        header,
        ["Ola", "Hansen", "ola@gmial.com", "Oslo GK", "1985"],
        ["Ola", "Hansen", "ola@klubb.no", "Fana GK", "1985"],
      ],
      [],
    );
    expect(plan.rows[0]).toMatchObject({ status: "ny", flagged: true });
    expect(plan.rows[0].reason).toContain("ola@gmail.com");
    expect(plan.rows[1].flagged).toBe(true);
  });

  it("leser den som meldte på", () => {
    const plan = planCheckinImport(
      [
        [...header, "Kontaktperson", "Kontaktperson e-post"],
        ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "", "Klara", "K@Klubb.no"],
      ],
      [],
    );
    expect(plan.rows[0].person).toMatchObject({
      contactName: "Klara",
      contactEmail: "k@klubb.no",
    });
  });
});

describe("planCheckinImport med en eksport uten deltakere", () => {
  // Kolonnene slik Checkin eksporterte dem 02.01.2027.
  const exportHeader = [
    "Ordre",
    "Navn",
    "Fakturamottaker",
    "Stillingstittel",
    "Bedrift/organisasjon",
    "Telefon",
    "E-post",
    "Kjønn",
    "Billett",
    "Påmeldt",
    "Billett – Venteliste",
  ];

  it("sier fra når filen bare har overskrifter", () => {
    expect(() => planCheckinImport([exportHeader], [])).toThrow(
      /ingen deltakere/,
    );
  });

  it("regner tomme rader som ingen deltakere", () => {
    expect(() =>
      planCheckinImport([exportHeader, exportHeader.map(() => " ")], []),
    ).toThrow(/ingen deltakere/);
  });
});

describe("navn, e-post og mobil er nok", () => {
  const short = ["Navn", "E-post", "Mobil"];
  const ola = ["Ola Testesen", "ola@eksempel.invalid", "900 00 000"];

  it("melder på uten klubb, kjønn og fødselsår", () => {
    const plan = planCheckinImport([short, ola], []);
    expect(plan.rows[0]).toMatchObject({
      status: "ny",
      reason: null,
      flagged: false,
      person: { phone: "900 00 000", clubName: "", birthYear: null },
    });
  });

  it("beholder klubben når lista ikke har den", () => {
    const registered = {
      email: "ola@eksempel.invalid",
      displayName: "Ola Testesen",
      clubName: "Hof GK",
      phone: "+4790000000",
      birthYear: 1990,
      enrolled: true,
    };
    expect(planCheckinImport([short, ola], [registered]).rows[0].status).toBe(
      "uendret",
    );
    expect(
      planCheckinImport([short, ola], [{ ...registered, phone: null }]).rows[0]
        .changes,
    ).toEqual(["mobil"]);
  });

  it("flagger manglende og for kort nummer, men melder på", () => {
    const plan = planCheckinImport(
      [
        short,
        ["Ola Testesen", "ola@eksempel.invalid", ""],
        ["Kari Testesen", "kari@eksempel.invalid", "1234"],
      ],
      [],
    );
    expect(plan.rows.map((row) => [row.status, row.flagged])).toEqual([
      ["ny", true],
      ["ny", true],
    ]);
    expect(plan.rows[0].reason).toBe("Mangler mobilnummer.");
  });

  it("sier fra når hele mobilkolonnen mangler", () => {
    const plan = planCheckinImport([short.slice(0, 2), ola.slice(0, 2)], []);
    expect(plan.missingPhoneColumn).toBe(true);
    expect(plan.rows[0]).toMatchObject({ status: "ny", flagged: false });
  });

  it("skiller to med samme navn på mobilnummeret", () => {
    const plan = planCheckinImport(
      [
        short,
        ola,
        ["Ola Testesen", "ola2@eksempel.invalid", "911 11 111"],
        ["Ola Testesen", "ola3@eksempel.invalid", "+47 90000000"],
      ],
      [],
    );
    expect(plan.rows.map((row) => row.status)).toEqual([
      "ny",
      "ny",
      "mulig_duplikat",
    ]);
  });
});

describe("lista slik Checkin faktisk fyller den ut", () => {
  // Formatet fra en ekte liste, med oppdiktede personer: klubbfeltet er tomt,
  // klubben står som fakturamottaker, og en ordre kan ha flere deltakere.
  const head = [
    "Ordre",
    "Navn",
    "Fakturamottaker",
    "Stillingstittel",
    "Bedrift/organisasjon",
    "Telefon",
    "E-post",
    "Kjønn",
    "Billett",
    "Påmeldt",
    "Billett – Venteliste",
  ];
  const line = (name: string, payer: string, email: string, phone: string) => [
    "90001",
    name,
    payer,
    "",
    "",
    phone,
    email,
    "Mann",
    "",
    "9. feb. 2026",
    "",
  ];
  const sheet = [
    head,
    line(
      "Ola Testesen",
      "LARVIK GOLFKLUBB",
      "Ola@eksempel.invalid",
      "900 00 001",
    ),
    line("kari Prøvesen", "Losby GK", "kari@eksempel.invalid", "900 00 002"),
    line(
      "Per Eksempelsen",
      "Eksempel Idrettsråd",
      "per@eksempel.invalid",
      "900 00 003",
    ),
  ];

  it("henter klubben fra fakturamottakeren bare når det er en kjent klubb", () => {
    const plan = planCheckinImport(sheet, []);
    expect(plan.counts.ny).toBe(3);
    expect(plan.rows.map((row) => row.person?.clubName)).toEqual([
      "Larvik GK",
      "Losby GK",
      "",
    ]);
    expect(plan.clubFromInvoice).toBe(true);
    expect(plan.unreadColumns).toEqual([]);
    expect(plan.rows[0].person).toMatchObject({
      email: "ola@eksempel.invalid",
      phone: "900 00 001",
    });
  });

  it("flagger navn med liten forbokstav", () => {
    const plan = planCheckinImport(sheet, []);
    expect(plan.rows.map((row) => row.flagged)).toEqual([false, true, false]);
    expect(plan.rows[1].reason).toBe("Navnet har liten forbokstav.");
  });

  it("lar fakturamottakeren aldri overstyre en registrert klubb", () => {
    const registered = planCheckinImport(sheet, []).rows.map((row) => ({
      ...row.person!,
      clubName: "Hof GK",
    }));
    const plan = planCheckinImport(sheet, registered);
    expect(plan.counts.uendret).toBe(3);
  });
});

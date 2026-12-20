type TestLoginIdentity = Readonly<{
  email: string;
  destination: string;
}>;

const syntheticAliases: Readonly<Record<string, TestLoginIdentity>> = {
  admin: {
    email: "admin.demo@nivaa.invalid",
    destination: "/admin/courses",
  },
  teacher: {
    email: "teacher.demo@nivaa.invalid",
    destination: "/teacher",
  },
  "teacher-t3": {
    email: "lead.t3@nivaa.invalid",
    destination: "/teacher",
  },
  student: {
    email: "student.demo@nivaa.invalid",
    destination: "/student",
  },
  // Henrik Aas: påmeldt Trener 1, 2 og 3 (demo/20261217_demostudent_alle_nivaer.sql).
  "student-t2": {
    email: "henrik.aas@nivaa.invalid",
    destination: "/student",
  },
  // Praksis i klubb med arbeidskrav: Trener 1 (Fana GK) og kurslederen for T2.
  "student-t1": {
    email: "marius.kvale@nivaa.invalid",
    destination: "/student/practice",
  },
  "teacher-t2": {
    email: "lead.t2@nivaa.invalid",
    destination: "/teacher/practice",
  },
  "student-emil": {
    email: "emil.berg@nivaa.invalid",
    destination: "/student",
  },
  "student-selma": {
    email: "selma.dahl@nivaa.invalid",
    destination: "/student",
  },
  "student-marius": {
    email: "marius.kvale@nivaa.invalid",
    destination: "/student",
  },
  "student-uten-kurs": {
    email: "uten.kurs@nivaa.invalid",
    destination: "/student",
  },
  "student-fullfort": {
    email: "kari.ferdig@nivaa.invalid",
    destination: "/student",
  },
  "student-amalie": {
    email: "amalie.solberg@nivaa.invalid",
    destination: "/student",
  },
  "student-bendik": {
    email: "bendik.nilsen@nivaa.invalid",
    destination: "/student",
  },
  // «Før studiestart» i demoen: nytt Trener 3-kull som starter 14.02.2027
  // (demo/20261220_for_studiestart.sql). Motstykket er student-selma og
  // teacher-t3, som er midt i 2026–2027-kullet.
  "student-for": {
    email: "vilde.var@nivaa.invalid",
    destination: "/student",
  },
  "teacher-for": {
    email: "tor.t3@nivaa.invalid",
    destination: "/teacher",
  },
  // «Fullført»: Trener 3 · 2025–2026, alt gjort og diplom klart
  // (demo/20261220_fullfort_kull.sql).
  "student-ferdig": {
    email: "sara.solheim@nivaa.invalid",
    destination: "/student",
  },
  "teacher-ferdig": {
    email: "kim.t3@nivaa.invalid",
    destination: "/teacher",
  },
  "teacher-two": {
    email: "teacher.two@nivaa.invalid",
    destination: "/teacher",
  },
};

export type TestLoginResolution =
  | Readonly<{ status: "disabled" }>
  | Readonly<{ status: "invalid" }>
  | (Readonly<{ status: "allowed" }> & TestLoginIdentity);

export function resolveTestLogin(
  enabled: boolean,
  readAlias: () => string | null,
): TestLoginResolution {
  if (!enabled) {
    return { status: "disabled" };
  }

  const alias = readAlias();
  const identity = alias ? syntheticAliases[alias] : undefined;

  if (!identity) {
    return { status: "invalid" };
  }

  return { status: "allowed", ...identity };
}

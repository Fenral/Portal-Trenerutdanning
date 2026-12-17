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

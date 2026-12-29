import { COLUMN_ALIASES, EMAIL_PATTERN, normalizeHeader } from "./checkin-plan";

export type YouthDriveListRow = Readonly<{ email: string; name: string }>;

/**
 * E-postene i Checkin-lista for Ungdomsdriven. Personene finnes alt på
 * Trener 1-kursene, så bare e-posten brukes. Andre kolonner kan være hva som
 * helst, i motsetning til i deltakerimporten, der de blir til profildata.
 */
export function readYouthDriveList(
  sheet: readonly (readonly string[])[],
): Readonly<{ rows: readonly YouthDriveListRow[]; invalid: number }> {
  const [header, ...dataRows] = sheet;
  const columnOf = (field: string) =>
    (header ?? []).findIndex((label) =>
      COLUMN_ALIASES[field].includes(normalizeHeader(label)),
    );
  const email = columnOf("email");
  if (email === -1) {
    throw new Error("Fant ingen kolonne for e-post i filen.");
  }
  const names = [
    columnOf("fullName"),
    columnOf("firstName"),
    columnOf("lastName"),
  ];

  const rows = new Map<string, YouthDriveListRow>();
  let invalid = 0;
  for (const row of dataRows) {
    if (row.every((value) => value.trim() === "")) continue;
    const address = (row[email] ?? "").trim().toLowerCase();
    if (!EMAIL_PATTERN.test(address)) {
      invalid += 1;
      continue;
    }
    rows.set(address, {
      email: address,
      name: names
        .map((index) => (row[index] ?? "").trim())
        .filter(Boolean)
        .join(" "),
    });
  }
  return { rows: [...rows.values()], invalid };
}

import { expect, test } from "@playwright/test";

import { packageWorkbook, rowXml, textCell } from "@/features/reporting/xlsx";

const NAMESPACE = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function checkinList(rows: readonly (readonly string[])[]): Buffer {
  const cells = rows
    .map((row, index) =>
      rowXml(
        index + 1,
        row.map((value, column) => textCell(column + 1, index + 1, value)),
      ),
    )
    .join("");
  return Buffer.from(
    packageWorkbook({
      sheetName: "Attendees",
      worksheetXml: `${XML}<worksheet xmlns="${NAMESPACE}"><sheetData>${cells}</sheetData></worksheet>`,
      stylesXml: `${XML}<styleSheet xmlns="${NAMESPACE}"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>`,
      title: "Attendees",
    }),
  );
}

test("admin uploads the Ungdomsdriven list and records who came", async ({
  page,
}) => {
  await page.goto("/test-login?as=admin");
  await page.goto("/admin/courses");
  await page.getByRole("link", { name: /Ungdomsdriven/ }).click();
  await expect(
    page.getByRole("heading", { name: "Ungdomsdriven 2026" }),
  ).toBeVisible();

  await page.getByText("Last opp påmeldingsliste").click();
  await page.getByLabel("Excel-fil fra Checkin").setInputFiles({
    name: "attendees-999-2026-12-27.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: checkinList([
      ["Ordre", "Navn", "E-post"],
      ["1", "Ingrid Gran", "ingrid.gran@nivaa.invalid"],
      ["2", "Ukjent Person", "ukjent@example.invalid"],
    ]),
  });
  await page.getByRole("button", { name: "Forhåndsvis" }).click();
  const list = page.getByRole("list", { name: "Personene på lista" });
  await expect(list.getByText("Ikke funnet")).toBeVisible();
  await expect(list.getByText("Ny", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Lagre lista" }).click();
  await expect(page.getByRole("status")).toContainText("Lista er lagret");

  const person = page.getByRole("checkbox", { name: /Ingrid Gran/ });
  await expect(person).toBeChecked();
  await person.uncheck();
  // Jakob har faktura-oppgaven som admin-operations.spec.ts bruker.
  await page.getByRole("checkbox", { name: /Jakob Fjell/ }).uncheck();
  await page.getByRole("button", { name: "Lagre oppmøte" }).click();
  await expect(page.getByRole("status")).toContainText("Oppmøtet er lagret");
  await expect(person).not.toBeChecked();

  await page.goto("/admin");
  await expect(
    page.getByRole("button", { name: /Ferdig\s+med Ingrid Gran/ }),
  ).toBeVisible();
});

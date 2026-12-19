import { describe, expect, it } from "vitest";

import { studentPageTipFor } from "@/features/guide/page-tips";

describe("studentPageTipFor", () => {
  it("finner tipset for en side og undersidene", () => {
    expect(studentPageTipFor("/student/practice")?.path).toBe(
      "/student/practice",
    );
    expect(studentPageTipFor("/student/assignments/abc")?.path).toBe(
      "/student/assignments",
    );
  });

  it("viser pensumtipset på kurssidene, ikke på kursoversikten", () => {
    expect(studentPageTipFor("/student/courses")).toBeUndefined();
    expect(studentPageTipFor("/student/courses/kurs-1")?.title).toBe(
      "Slik jobber du med pensum",
    );
  });

  it("gir ingen tips på Hjem, der rundturen starter", () => {
    expect(studentPageTipFor("/student")).toBeUndefined();
  });

  it("forveksler ikke sider med felles prefiks", () => {
    expect(studentPageTipFor("/student/practicex")).toBeUndefined();
  });
});

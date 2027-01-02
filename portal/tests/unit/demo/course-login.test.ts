import { describe, expect, it } from "vitest";

import { demoCourseLoginHref } from "@/features/demo/course-login";

const TRENER_1 = "b1010000-0000-0000-0000-000000000005";

describe("demoCourseLoginHref", () => {
  it("bytter til deltakeren som går på kurset", () => {
    expect(demoCourseLoginHref(true, TRENER_1)).toBe(
      "/test-login?as=student-marius&niva=1",
    );
  });

  it("gjør ingenting utenfor demoen, uten kurs eller for andre kurs", () => {
    expect(demoCourseLoginHref(false, TRENER_1)).toBeNull();
    expect(demoCourseLoginHref(true, undefined)).toBeNull();
    expect(
      demoCourseLoginHref(true, "b1010000-0000-0000-0000-000000000001"),
    ).toBeNull();
  });
});

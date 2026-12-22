import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DemoRoleSwitcher } from "@/components/shell/DemoRoleSwitcher";

afterEach(cleanup);

function href(name: string): string | null {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("DemoRoleSwitcher", () => {
  it("lar studenten velge Trener 1, 2 og 3 og markerer nivået som vises", () => {
    render(<DemoRoleSwitcher currentLevel={2} currentRole="student" />);
    expect(href("Trener 1")).toBe("/test-login?as=student-marius");
    expect(href("Trener 2")).toBe("/test-login?as=student-t2&niva=2");
    expect(href("Trener 3")).toBe("/test-login?as=student-selma");
    expect(
      screen
        .getByRole("link", { name: "Trener 2" })
        .getAttribute("aria-current"),
    ).toBe("true");
    // Rollebytte holder nivået.
    expect(href("Kurslærer")).toBe("/test-login?as=teacher-t2");
  });

  it("har nivåvalget også før start og etter fullført", () => {
    render(
      <DemoRoleSwitcher
        currentLevel={3}
        currentRole="teacher"
        phase="completed"
      />,
    );
    expect(href("Trener 1")).toBe("/test-login?as=teacher");
    // Trener 3 blir stående i samme tidspunkt, også ved rollebytte.
    expect(href("Trener 3")).toBe("/test-login?as=teacher-ferdig");
    expect(href("Student")).toBe("/test-login?as=student-ferdig");
  });

  it("viser ikke nivå for admin", () => {
    render(<DemoRoleSwitcher currentRole="admin" />);
    expect(screen.queryByRole("link", { name: "Trener 1" })).toBeNull();
  });
});

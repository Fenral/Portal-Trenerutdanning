import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Home from "@/app/page";

describe("portal landing page", () => {
  it("offers exactly four entrances: explore plus the three roles", () => {
    // Rotsiden viser rollevelgeren kun i demo-modus (redirect ellers).
    vi.stubEnv("DEMO_MODE", "true");
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Hvordan vil du gå inn?",
      }),
    ).toBeVisible();
    expect(screen.getByText("Demo · fiktive data")).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Utforsk portalen/ }),
    ).toHaveAttribute("href", "/test-login?as=student-selma");
    expect(
      screen.getByRole("link", { name: /Start som student/ }),
    ).toHaveAttribute("href", "/test-login?as=student-selma");
    expect(
      screen.getByRole("link", { name: /Start som kurslærer/ }),
    ).toHaveAttribute("href", "/test-login?as=teacher-t3");
    expect(
      screen.getByRole("link", { name: /Start som administrator/ }),
    ).toHaveAttribute("href", "/test-login?as=admin");

    // Bare de fire valgene står på siden.
    expect(
      screen.getByRole("navigation", { name: "Inngang til portalen" }),
    ).toBeVisible();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    // Personaen skal ut av overskriften (dokumentoversikt/rotor).
    expect(
      screen.getByRole("heading", { level: 2, name: "Student" }),
    ).toBeVisible();
    // Fragmentmålet for hopplenken må kunne få fokus.
    expect(document.querySelector("#main-content")).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });
});

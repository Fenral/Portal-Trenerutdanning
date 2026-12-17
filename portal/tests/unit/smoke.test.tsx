import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Home from "@/app/page";

describe("portal landing page", () => {
  it("presents the demo and exposes the three role entrances", () => {
    // Rotsiden viser rollevelgeren kun i demo-modus (redirect ellers).
    vi.stubEnv("DEMO_MODE", "true");
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        // <br> mellom setningene gir ingen mellomrom i det tilgjengelige navnet.
        name: "Ett læringsløp.Tre idretter.Én portal.",
      }),
    ).toBeVisible();
    expect(screen.getByText("Demo · fiktive data")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Utforsk læringsløpet" }),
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

    // —— UU-fiksene ——
    // SC 2.2.2: morphen kan stanses uten å endre OS-innstilling.
    expect(
      screen.getByRole("checkbox", { name: "Pause bevegelsen" }),
    ).toBeVisible();
    // Personaen skal ut av overskriften (dokumentoversikt/rotor).
    expect(
      screen.getByRole("heading", { level: 3, name: "Student" }),
    ).toBeVisible();
    // Fragmentmålene for hopplenken og «Velg rolle først» må kunne få fokus.
    expect(document.querySelector("#main-content")).toHaveAttribute(
      "tabindex",
      "-1",
    );
    expect(document.querySelector("#roller")).toHaveAttribute("tabindex", "-1");
  });
});

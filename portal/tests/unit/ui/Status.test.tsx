import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Status } from "@/components/ui/Status";

describe("Status", () => {
  it("never communicates pace with color alone", () => {
    const { container } = render(<Status tone="warning">Litt bak</Status>);

    // Selve invarianten: teksten står der, og et ikon følger den. Fargen er
    // det tredje laget, aldri det eneste.
    expect(screen.getByText("Litt bak")).toBeVisible();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("er ikke en live-region som standard", () => {
    render(<Status tone="info">Til vurdering</Status>);

    // En liste med tjue statuser skal ikke lese seg selv opp ved sidelasting.
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("blir live-region når statusen er svar på en handling", () => {
    render(
      <Status live tone="success">
        Lagret
      </Status>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Lagret");
  });
});

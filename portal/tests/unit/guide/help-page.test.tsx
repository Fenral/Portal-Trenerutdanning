import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HelpPage } from "@/components/guide/HelpPage";
import { HELP_CONTENT } from "@/features/guide/help";

describe("HelpPage", () => {
  it("lenker hver seksjon fra innholdslista og kan starte rundturen", () => {
    render(<HelpPage role="student" />);
    const toc = screen.getByRole("navigation", { name: "Innhold" });
    for (const section of HELP_CONTENT.student.sections) {
      const link = toc.querySelector(`a[href="#${section.id}"]`);
      expect(link?.textContent).toBe(section.title);
      expect(document.getElementById(section.id)).not.toBeNull();
    }
    expect(
      screen.getByRole("button", { name: "Start rundturen" }),
    ).toBeVisible();
  });

  it("lenker sidene som nevnes i teksten", () => {
    render(<HelpPage role="student" />);
    expect(
      screen.getAllByRole("link", { name: "Mine diplomer" })[0],
    ).toHaveAttribute("href", "/student/certificates");
    expect(screen.getAllByRole("link", { name: "Praksis" })[0]).toHaveAttribute(
      "href",
      "/student/practice",
    );
  });
});

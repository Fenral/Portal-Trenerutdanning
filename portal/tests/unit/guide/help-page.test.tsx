import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HelpPage } from "@/components/guide/HelpPage";
import { HELP_CONTENT } from "@/features/guide/help";

describe("HelpPage", () => {
  it("viser spørsmålene, med svaret ett klikk inn, og kan starte rundturen", () => {
    render(<HelpPage role="student" />);
    for (const section of HELP_CONTENT.student.sections) {
      const answer = document.getElementById(section.id);
      const fold = answer?.closest("details");
      expect(fold?.open).toBe(false);
      expect(fold?.querySelector("summary")?.textContent).toBe(section.title);
    }
    expect(
      screen.getByRole("button", { name: "Start rundturen" }),
    ).toBeInTheDocument();
  });

  it("lenker bare til sider leseren har, i kurset hun står i", () => {
    render(
      <HelpPage
        pageHref={(href) =>
          href === "/student/assignments" ? null : `${href}?kurs=k1`
        }
        role="student"
      />,
    );
    expect(
      document.querySelector('a[href^="/student/assignments"]'),
    ).toBeNull();
    expect(
      document.querySelector('a[href="/student/practice?kurs=k1"]'),
    ).not.toBeNull();
  });

  it("lenker sidene som nevnes i teksten", () => {
    render(<HelpPage role="student" />);
    expect(
      screen.getAllByRole("link", { name: "Mine diplomer", hidden: true })[0],
    ).toHaveAttribute("href", "/student/certificates");
    expect(
      screen.getAllByRole("link", { name: "Praksis", hidden: true })[0],
    ).toHaveAttribute("href", "/student/practice");
  });
});

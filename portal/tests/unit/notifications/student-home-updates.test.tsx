import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StudentHomeUpdates } from "@/features/notifications/StudentHomeUpdates";
import type {
  StudentNotification,
  StudentNotificationList,
} from "@/features/notifications/student-notifications";

const items: readonly StudentNotification[] = [
  {
    id: "review:rev-1",
    kind: "review",
    label: "Vurdering",
    title: "Refleksjonsnotat",
    detail: "Godkjent",
    tone: "success",
    at: "2026-09-03T09:00:00Z",
    href: "/student/assignments/act-1",
  },
  {
    id: "deadline:ovr-1",
    kind: "deadline",
    label: "Individuell frist",
    title: "Praksislogg",
    detail: "Frist 1. oktober 2026, 23:59",
    tone: "info",
    at: "2026-09-02T09:00:00Z",
    href: "/student/assignments/act-2",
  },
  {
    id: "message:msg-1",
    kind: "message",
    label: "Ny melding",
    title: "Kari Lærer",
    detail: "Ulest melding",
    tone: "info",
    at: "2026-09-01T09:00:00Z",
    href: "/student/messages/enr-1/prof-teacher",
  },
];

const notifications: StudentNotificationList = {
  items,
  totalInWindow: items.length,
};

const empty: StudentNotificationList = { items: [], totalInWindow: 0 };

// Oppsettet registrerer ikke RTLs auto-cleanup (globals er av), så uten dette
// ville forrige tests DOM fortsatt ligge der og gi falske treff.
afterEach(cleanup);

describe("StudentHomeUpdates", () => {
  it("gir skjermleseren en liste med ett element per varsel, ikke løse divver", () => {
    render(<StudentHomeUpdates notifications={notifications} pace="yellow" />);

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(
      within(items[0]).getByRole("link", { name: /Refleksjonsnotat/ }),
    ).toHaveAttribute("href", "/student/assignments/act-1");
    expect(screen.getByText("Individuell frist")).toBeVisible();
    expect(screen.getByText("Ny melding")).toBeVisible();
    // «Ny» er reservert for meldinger, som faktisk har lesetilstand.
    expect(screen.queryByText("Ny vurdering")).toBeNull();
  });

  it("viser planstatus med tekst og symbol, aldri farge alene", () => {
    const { container } = render(
      <StudentHomeUpdates notifications={empty} pace="yellow" />,
    );

    const status = screen.getByText("Litt bak");
    expect(status).toBeVisible();
    expect(
      status.closest(".nivaa-status")?.querySelector("svg"),
    ).not.toBeNull();
    expect(container.querySelector("aside")).not.toBeNull();
  });

  it("sier ingenting om planen når kurset ikke har milepæler", () => {
    render(<StudentHomeUpdates notifications={notifications} pace={null} />);

    expect(screen.queryByText("I rute")).toBeNull();
    expect(screen.queryByText("Litt bak")).toBeNull();
    expect(screen.queryByText("Må følges opp")).toBeNull();
  });

  it("sier fra når lista er kappet i stedet for å forkaste stille", () => {
    render(
      <StudentHomeUpdates
        notifications={{ items, totalInWindow: 8 }}
        pace={null}
      />,
    );

    expect(
      screen.getByText(
        "5 eldre hendelser fra de siste 30 dagene vises ikke her.",
      ),
    ).toBeVisible();
  });

  it("forsvinner helt når det verken er varsler eller plan", () => {
    const { container } = render(
      <StudentHomeUpdates notifications={empty} pace={null} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

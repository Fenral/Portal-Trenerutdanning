import { describe, expect, it } from "vitest";

import {
  type Announcement,
  homeBoard,
  isOnHome,
  parseAnnouncementInput,
  parseContactInfo,
  SHARED_SENDER,
  senderName,
} from "@/features/announcements/announcements";

const now = new Date("2026-12-18T22:30:00Z"); // 23.30 i Oslo

function item(
  id: string,
  createdAt: string,
  extra: Partial<Announcement> = {},
): Announcement {
  return {
    id,
    courseRunId: "run",
    authorName: "Fredrik (kurslærer)",
    title: `Beskjed ${id}`,
    body: "",
    linkUrl: null,
    pinned: false,
    visibleUntil: null,
    createdAt,
    ...extra,
  };
}

describe("isOnHome", () => {
  it("tar med siste dag i norsk tid", () => {
    expect(
      isOnHome(
        item("a", "2026-12-01T10:00:00Z", { visibleUntil: "2026-12-18" }),
        now,
      ),
    ).toBe(true);
    expect(
      isOnHome(
        item("b", "2026-12-01T10:00:00Z", { visibleUntil: "2026-12-17" }),
        now,
      ),
    ).toBe(false);
  });
});

describe("homeBoard", () => {
  it("viser festet som stripe og de nyeste andre i kortet", () => {
    const board = homeBoard(
      [
        item("gammel", "2026-12-01T10:00:00Z"),
        item("festet", "2026-12-02T10:00:00Z", { pinned: true }),
        item("ny", "2026-12-17T10:00:00Z"),
        item("utlopt", "2026-12-18T10:00:00Z", { visibleUntil: "2026-12-10" }),
        item("midt", "2026-12-10T10:00:00Z"),
        item("eldst", "2026-11-01T10:00:00Z"),
      ],
      now,
    );
    expect(board.pinned?.id).toBe("festet");
    expect(board.latest.map((entry) => entry.id)).toEqual([
      "ny",
      "midt",
      "gammel",
    ]);
    expect(board.total).toBe(6);
  });
});

describe("parseAnnouncementInput", () => {
  it("krever tittel og https-lenke", () => {
    expect(parseAnnouncementInput({ title: " " })).toEqual({
      ok: false,
      error: "title-missing",
    });
    expect(
      parseAnnouncementInput({ title: "Hei", linkUrl: "http://x.no" }),
    ).toEqual({
      ok: false,
      error: "link-invalid",
    });
  });

  it("leser feste og tomme felt som null", () => {
    expect(
      parseAnnouncementInput({
        title: " Hei ",
        pinned: "on",
        linkUrl: "",
        visibleUntil: "",
      }),
    ).toEqual({
      ok: true,
      value: {
        title: "Hei",
        body: "",
        linkUrl: null,
        pinned: true,
        visibleUntil: null,
      },
    });
  });
});

describe("senderName", () => {
  it("bruker Trenerutdanningen som standard", () => {
    expect(senderName("shared", "Liv", "kurslærer")).toBe(SHARED_SENDER);
    expect(senderName("", "Liv", "kurslærer")).toBe("Trenerutdanningen");
  });

  it("viser navn og rolle når avsenderen velger det", () => {
    expect(senderName("personal", "Liv", "kurslærer")).toBe("Liv (kurslærer)");
  });
});

describe("parseContactInfo", () => {
  it("krever kontaktinfo databasen godtar", () => {
    expect(parseContactInfo("  Lars, 900 00 000 ")).toBe("Lars, 900 00 000");
    expect(parseContactInfo("  ")).toBeNull();
    expect(parseContactInfo("x".repeat(201))).toBeNull();
  });
});

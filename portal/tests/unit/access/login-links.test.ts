import { describe, expect, it } from "vitest";

import {
  issueLogin,
  profilesNeverSignedIn,
} from "@/features/access/accounts/admin-accounts";
import { redeemLoginLink } from "@/features/access/accounts/login-link";

type Rows = Readonly<Record<string, readonly Record<string, unknown>[]>>;

/** Svarer med radene i tabellen og husker hva som ble slettet og lagt til. */
function clientWith(rows: Rows, signedIn: readonly string[] = []) {
  const writes: string[] = [];
  const from = (table: string) => {
    const data = rows[table] ?? [];
    const query: Record<string, unknown> = {
      then: (resolve: (value: unknown) => void) =>
        resolve({ data, error: null }),
      maybeSingle: async () => ({ data: data[0] ?? null, error: null }),
    };
    for (const method of ["select", "eq", "neq", "is", "in", "order", "limit"])
      query[method] = () => query;
    for (const method of ["insert", "update", "delete"])
      query[method] = () => {
        writes.push(`${method} ${table}`);
        return query;
      };
    return query;
  };
  const admin = {
    getUserById: async (id: string) => ({
      data: {
        user: { last_sign_in_at: signedIn.includes(id) ? "2027-01-02" : null },
      },
      error: null,
    }),
    updateUserById: async () => ({ error: null }),
    generateLink: async () => ({
      data: { properties: { hashed_token: "bevis" } },
      error: null,
    }),
  };
  return { client: { from, auth: { admin } } as never, writes };
}

const actor = { profileId: "admin", userId: "admin-user" };

describe("lenker til et helt kurs", () => {
  it("tar med dem som har en konto de aldri har brukt", async () => {
    const { client } = clientWith(
      {
        enrollments: [
          { profile_id: "uten-konto" },
          { profile_id: "aldri-inne" },
          { profile_id: "har-vært-inne" },
          { profile_id: "sperret" },
        ],
        user_accounts: [
          { profile_id: "aldri-inne", user_id: "u1", is_active: true },
          { profile_id: "har-vært-inne", user_id: "u2", is_active: true },
          { profile_id: "sperret", user_id: "u3", is_active: false },
        ],
      },
      ["u2"],
    );

    expect(await profilesNeverSignedIn(client, "kurs")).toEqual([
      "uten-konto",
      "aldri-inne",
    ]);
  });
});

describe("eldre lenker", () => {
  const rows: Rows = {
    profiles: [
      {
        id: "p1",
        display_name: "Kari Test",
        normalized_email: "kari@example.invalid",
      },
    ],
    user_accounts: [
      { user_id: "u1", normalized_email: "kari@example.invalid" },
    ],
  };

  it("slutter å virke når administrator lager en ny lenke", async () => {
    const { client, writes } = clientWith(rows);
    await issueLogin(client, actor, "p1");
    expect(writes).toContain("delete login_links");
  });

  it("blir stående når e-postkøen eller kurslista lager en ny", async () => {
    const { client, writes } = clientWith(rows);
    await issueLogin(client, actor, "p1", { keepOlderLinks: true });
    expect(writes).toContain("insert login_links");
    expect(writes).not.toContain("delete login_links");
  });

  it("slettes når én av dem er brukt", async () => {
    const { client, writes } = clientWith({
      login_links: [
        {
          id: "l1",
          profile_id: "p1",
          user_id: "u1",
          expires_at: "2999-01-01",
          used_at: null,
        },
      ],
      user_accounts: [
        { normalized_email: "kari@example.invalid", is_active: true },
      ],
    });

    expect((await redeemLoginLink(client, "a".repeat(43))).state).toBe("valid");
    expect(writes).toEqual(["update login_links", "delete login_links"]);
  });
});

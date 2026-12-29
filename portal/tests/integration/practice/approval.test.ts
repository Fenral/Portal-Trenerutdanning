import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const practiceActivityId = "a3200000-0000-0000-0000-000000000005";
const courseRunId = "b1030000-0000-0000-0000-000000000001";
const emilProfileId = "c0000000-0000-0000-0000-000000000006";
const selmaProfileId = "c0000000-0000-0000-0000-000000000007";

function loadLocalEnvironment(): void {
  if (!existsSync(".env.local")) return;

  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const separator = line.indexOf("=");

    if (separator > 0 && !line.startsWith("#")) {
      process.env[line.slice(0, separator)] ??= line.slice(separator + 1);
    }
  }
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value)
    throw new Error(`Missing integration environment variable: ${name}`);
  return value;
}

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function signedInClient(email: string): Promise<SupabaseClient> {
  const client = createClient(
    requiredEnvironment("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnvironment("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        storageKey: `practice-${email}-${randomUUID()}`,
      },
    },
  );
  const { error } = await client.auth.signInWithPassword({
    email,
    password: requiredEnvironment("E2E_DEMO_PASSWORD"),
  });
  assertNoError(error);
  return client;
}

async function enrollmentId(
  adminClient: SupabaseClient,
  profileId: string,
): Promise<string> {
  const result = await adminClient
    .from("enrollments")
    .select("id")
    .eq("course_run_id", courseRunId)
    .eq("profile_id", profileId)
    .single();
  assertNoError(result.error);
  if (!result.data) throw new Error("Practice enrollment was not found");
  return result.data.id;
}

async function addEntry(
  studentClient: SupabaseClient,
  targetEnrollmentId: string,
  input: Readonly<{
    minutes: number;
    category: "delivery" | "planning";
    idempotencyKey?: string;
  }>,
) {
  return studentClient.rpc("add_practice_entry", {
    target_enrollment_id: targetEnrollmentId,
    target_activity_id: practiceActivityId,
    target_occurred_on: "2026-08-20",
    target_minutes: input.minutes,
    target_category: input.category,
    target_description: "Praksis i egen klubb",
    target_idempotency_key: input.idempotencyKey ?? randomUUID(),
  });
}

describe.sequential("practice approval workflow", () => {
  let adminClient: SupabaseClient;
  let teacherClient: SupabaseClient;
  let emilClient: SupabaseClient;
  let selmaClient: SupabaseClient;
  let administratorClient: SupabaseClient;
  let emilEnrollmentId: string;
  let selmaEnrollmentId: string;

  beforeAll(async () => {
    loadLocalEnvironment();
    adminClient = createClient(
      requiredEnvironment("NEXT_PUBLIC_SUPABASE_URL"),
      requiredEnvironment("SUPABASE_SECRET_KEY"),
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    [teacherClient, emilClient, selmaClient, administratorClient] =
      await Promise.all([
        signedInClient("lead.t3@nivaa.invalid"),
        signedInClient("emil.berg@nivaa.invalid"),
        signedInClient("selma.dahl@nivaa.invalid"),
        signedInClient("admin.demo@nivaa.invalid"),
      ]);
    [emilEnrollmentId, selmaEnrollmentId] = await Promise.all([
      enrollmentId(adminClient, emilProfileId),
      enrollmentId(adminClient, selmaProfileId),
    ]);
  });

  async function sendToMentor(
    studentClient: SupabaseClient,
    targetEnrollmentId: string,
  ): Promise<string> {
    const signoff = await studentClient.rpc("request_practice_signoff", {
      target_enrollment_id: targetEnrollmentId,
      target_activity_id: practiceActivityId,
      target_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    assertNoError(signoff.error);
    const tokenHash = randomBytes(32).toString("hex");
    const forbidden = await studentClient.rpc("set_practice_link_token", {
      target_link_id: signoff.data.linkId,
      target_token_hash: tokenHash,
    });
    expect(forbidden.error?.code).toBe("42501");
    assertNoError(
      (
        await adminClient.rpc("set_practice_link_token", {
          target_link_id: signoff.data.linkId,
          target_token_hash: tokenHash,
        })
      ).error,
    );
    return tokenHash;
  }

  it("rejects 44h59m, and only the mentor's yes counts", async () => {
    const definition = await adminClient
      .from("practice_definitions")
      .update({ approval_mode: "manual_review", auto_delay_hours: null })
      .eq("activity_id", practiceActivityId);
    assertNoError(definition.error);

    const idempotencyKey = randomUUID();
    const first = await addEntry(emilClient, emilEnrollmentId, {
      minutes: 2699,
      category: "delivery",
      idempotencyKey,
    });
    assertNoError(first.error);

    const duplicate = await addEntry(emilClient, emilEnrollmentId, {
      minutes: 2699,
      category: "delivery",
      idempotencyKey,
    });
    assertNoError(duplicate.error);
    expect(duplicate.data.entryId).toBe(first.data.entryId);

    const hiddenFromAnotherStudent = await selmaClient
      .from("practice_entries")
      .select("id")
      .eq("id", first.data.entryId);
    assertNoError(hiddenFromAnotherStudent.error);
    expect(hiddenFromAnotherStudent.data).toEqual([]);

    const mentor = {
      target_enrollment_id: emilEnrollmentId,
      target_activity_id: practiceActivityId,
      target_full_name: "Kari Mentor",
      target_email: "kari.mentor@example.invalid",
    };
    assertNoError(
      (await emilClient.rpc("set_practice_supervisor", mentor)).error,
    );
    const tooEarly = await emilClient.rpc("request_practice_signoff", {
      target_enrollment_id: emilEnrollmentId,
      target_activity_id: practiceActivityId,
      target_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(tooEarly.error?.message).toBe("PRACTICE_MINUTES_MISSING:1");

    const finalMinute = await addEntry(emilClient, emilEnrollmentId, {
      minutes: 1,
      category: "delivery",
    });
    assertNoError(finalMinute.error);

    // Utenom mentoren finnes det ingen vei inn.
    const direct = await emilClient.rpc("submit_practice", {
      target_enrollment_id: emilEnrollmentId,
      target_activity_id: practiceActivityId,
    });
    expect(direct.error?.code).toBe("42501");

    const tokenHash = await sendToMentor(emilClient, emilEnrollmentId);
    const answer = {
      target_token_hash: tokenHash,
      target_mentor_name: "Kari Mentor",
      target_approved: true,
      target_comment: null,
    };
    const selfApproval = await emilClient.rpc(
      "answer_practice_as_mentor",
      answer,
    );
    expect(selfApproval.error?.code).toBe("42501");

    const approved = await adminClient.rpc("answer_practice_as_mentor", answer);
    assertNoError(approved.error);
    expect(approved.data).toMatchObject({ status: "approved_manual" });

    const submission = await adminClient
      .from("practice_submissions")
      .select("id,version_number")
      .eq("enrollment_id", emilEnrollmentId)
      .single();
    assertNoError(submission.error);
    const teacherReview = await teacherClient.rpc(
      "review_practice_submission",
      {
        target_submission_id: submission.data?.id,
        target_action: "spot_check_revoke",
        target_comment: "Kurslæreren avgjør ikke lenger.",
      },
    );
    expect(teacherReview.error?.message).toBe(
      "ASSESSMENT_REQUIRES_ADMINISTRATOR",
    );
  });

  it("lets the administrator approve for a silent mentor, and set it back", async () => {
    assertNoError(
      (
        await addEntry(selmaClient, selmaEnrollmentId, {
          minutes: 2160,
          category: "delivery",
        })
      ).error,
    );
    assertNoError(
      (
        await addEntry(selmaClient, selmaEnrollmentId, {
          minutes: 540,
          category: "planning",
        })
      ).error,
    );

    const planningOverflow = await addEntry(selmaClient, selmaEnrollmentId, {
      minutes: 1,
      category: "planning",
    });
    expect(planningOverflow.error?.message).toBe(
      "PRACTICE_PLANNING_LIMIT_EXCEEDED:1",
    );

    assertNoError(
      (
        await selmaClient.rpc("set_practice_supervisor", {
          target_enrollment_id: selmaEnrollmentId,
          target_activity_id: practiceActivityId,
          target_full_name: "Ola Mentor",
          target_email: "ola.mentor@example.invalid",
        })
      ).error,
    );
    const tokenHash = await sendToMentor(selmaClient, selmaEnrollmentId);

    const decide = (
      client: SupabaseClient,
      approved: boolean,
      comment: string,
    ) =>
      client.rpc("decide_practice_as_administrator", {
        target_enrollment_id: selmaEnrollmentId,
        target_activity_id: practiceActivityId,
        target_approved: approved,
        target_comment: comment,
      });
    expect((await decide(teacherClient, true, "Ok")).error?.message).toBe(
      "PRACTICE_REVIEW_FORBIDDEN",
    );
    const approved = await decide(administratorClient, true, "Ringte mentor.");
    assertNoError(approved.error);
    expect(approved.data).toMatchObject({ status: "approved_manual" });

    const tooLate = await adminClient.rpc("answer_practice_as_mentor", {
      target_token_hash: tokenHash,
      target_mentor_name: "Ola Mentor",
      target_approved: false,
      target_comment: "For sent.",
    });
    expect(tooLate.error?.message).toBe("PRACTICE_SUPERVISOR_LINK_INVALID");

    const revoked = await decide(
      administratorClient,
      false,
      "Mentoren tok kontakt.",
    );
    assertNoError(revoked.error);
    expect(revoked.data).toMatchObject({ status: "revision_required" });
  });
});

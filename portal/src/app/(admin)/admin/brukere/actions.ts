"use server";

import { missingDiplomaText } from "@/features/courses/previous-level";
import { revalidatePath } from "next/cache";

import { requireAdministratorActor } from "@/features/access/accounts/actor";
import {
  AccountError,
  addPerson,
  issueLogin,
  profilesNeverSignedIn,
  setLoginActive,
  updatePerson,
  type AccountErrorCode,
  type IssuedCredential,
} from "@/features/access/accounts/admin-accounts";
import {
  deliverLoginLinks,
  deliverySummary,
} from "@/features/access/accounts/login-mail";

export type AccountActionState = Readonly<{
  status: "idle" | "ok" | "error";
  message: string;
  credentials: readonly IssuedCredential[];
  /** Det som ble skrevet inn, slik at skjemaet ikke tømmes ved feil. */
  values?: Readonly<Record<string, string>>;
}>;

const pagePath = "/admin/brukere";

const errorText: Readonly<Record<AccountErrorCode, string>> = {
  INVALID_INPUT:
    "Sjekk at navnet har minst to tegn og at e-postadressen er skrevet riktig.",
  COURSE_REQUIRED: "Velg hvilket kurs personen skal knyttes til.",
  COURSE_NOT_FOUND: "Kurset finnes ikke lenger. Last siden på nytt.",
  PROFILE_NOT_FOUND: "Personen finnes ikke lenger. Last siden på nytt.",
  EMAIL_HAS_UNLINKED_LOGIN:
    "E-postadressen har allerede en innlogging som ikke er koblet til personen. Ta kontakt med teknisk ansvarlig.",
  EMAIL_IN_USE:
    "En annen person har denne e-postadressen. Er det samme person, slår du dem sammen under Duplikater.",
  ENROLLMENT_WITHDRAWN:
    "Personen har sluttet på eller er flyttet fra dette kurset. Gjenåpne eller flytt deltakeren på kurssiden i stedet.",
  ENROLLMENT_ALREADY_ACTIVE:
    "Personen er alt på et kurs som ikke er over. Flytt deltakeren på kurssiden i stedet.",
  SELF_DEACTIVATION: "Du kan ikke sperre din egen innlogging.",
  FAILED: "Noe gikk galt, og ingenting ble lagret. Prøv igjen.",
};

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function failure(error: unknown): AccountActionState {
  if (error instanceof AccountError) {
    return { status: "error", message: errorText[error.code], credentials: [] };
  }
  throw error;
}

export async function addPersonAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const actor = await requireAdministratorActor();
  const values = Object.fromEntries(
    ["displayName", "email", "clubName", "phone", "role", "courseRunId"].map(
      (name) => [name, text(formData, name)],
    ),
  );

  try {
    const person = await addPerson(actor.adminClient, actor, {
      displayName: text(formData, "displayName"),
      email: text(formData, "email"),
      clubName: text(formData, "clubName") || undefined,
      phone: text(formData, "phone") || undefined,
      role: text(formData, "role"),
      courseRunId: text(formData, "courseRunId") || undefined,
    });

    let credentials: IssuedCredential[] = [];
    if (formData.get("createLogin") === "on") {
      // Har personen innlogging fra før, skal «legg til rolle» ikke bytte
      // passordet deres uten at admin ba om det.
      const { data: existing, error } = await actor.adminClient
        .from("user_accounts")
        .select("user_id")
        .eq("profile_id", person.profileId)
        .limit(1);
      if (error) throw new AccountError("FAILED");
      if ((existing ?? []).length === 0) {
        credentials.push(
          await issueLogin(actor.adminClient, actor, person.profileId),
        );
      }
    }

    credentials = await deliverLoginLinks(credentials);
    revalidatePath(pagePath);
    return {
      status: "ok",
      message:
        (person.createdProfile
          ? `${person.displayName} er lagt til.`
          : `${person.displayName} fantes fra før og har fått den nye tilgangen.`) +
        (person.missingLevel
          ? ` ${missingDiplomaText(person.missingLevel)}.`
          : "") +
        deliverySummary(credentials),
      credentials,
    };
  } catch (error) {
    return { ...failure(error), values };
  }
}

export async function updatePersonAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const actor = await requireAdministratorActor();
  const values = Object.fromEntries(
    ["profileId", "displayName", "email", "clubName", "levelBeforePortal"].map(
      (name) => [name, text(formData, name)],
    ),
  );

  try {
    const person = await updatePerson(actor.adminClient, actor, values);
    revalidatePath(pagePath);
    return {
      status: "ok",
      message:
        `${person.displayName} er lagret.` +
        (person.loginEmail
          ? ` Brukernavnet er nå ${person.loginEmail}. Passordet er det samme.`
          : ""),
      credentials: [],
    };
  } catch (error) {
    return { ...failure(error), values };
  }
}

export async function issueLoginAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const actor = await requireAdministratorActor();

  try {
    const [credential] = await deliverLoginLinks([
      await issueLogin(actor.adminClient, actor, text(formData, "profileId")),
    ]);
    revalidatePath(pagePath);
    return {
      status: "ok",
      message:
        (credential.created
          ? `Innlogging er laget for ${credential.displayName}.`
          : `${credential.displayName} har fått ny lenke. Det gamle passordet og eldre lenker virker ikke lenger.`) +
        deliverySummary([credential]),
      credentials: [credential],
    };
  } catch (error) {
    return failure(error);
  }
}

export async function issueCourseLoginsAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const actor = await requireAdministratorActor();
  const courseRunId = text(formData, "courseRunId");
  if (!courseRunId) {
    return {
      status: "error",
      message: errorText.COURSE_REQUIRED,
      credentials: [],
    };
  }

  try {
    const profileIds = await profilesNeverSignedIn(
      actor.adminClient,
      courseRunId,
    );
    let credentials: IssuedCredential[] = [];
    let failed = 0;
    for (const profileId of profileIds) {
      try {
        credentials.push(
          await issueLogin(actor.adminClient, actor, profileId, {
            keepOlderLinks: true,
          }),
        );
      } catch {
        // Også uventede feil telles, ellers ville passordene som alt er
        // laget i denne runden gått tapt for den som skal dele dem ut.
        failed += 1;
      }
    }

    credentials = await deliverLoginLinks(credentials);
    revalidatePath(pagePath);
    if (credentials.length === 0 && failed === 0) {
      return {
        status: "ok",
        message: "Alle på kurset har logget inn.",
        credentials: [],
      };
    }
    return {
      status: failed > 0 && credentials.length === 0 ? "error" : "ok",
      message:
        `Lenke er laget for ${credentials.length} ${credentials.length === 1 ? "person" : "personer"}.` +
        (failed > 0
          ? ` ${failed} kunne ikke opprettes, prøv dem enkeltvis.`
          : "") +
        deliverySummary(credentials),
      credentials,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function setLoginActiveAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const actor = await requireAdministratorActor();
  const active = text(formData, "active") === "true";

  try {
    await setLoginActive(
      actor.adminClient,
      actor,
      text(formData, "profileId"),
      active,
    );
    revalidatePath(pagePath);
    return {
      status: "ok",
      message: active
        ? "Innloggingen er åpnet igjen."
        : "Innloggingen er sperret. Personen kan ikke logge inn før den åpnes igjen.",
      credentials: [],
    };
  } catch (error) {
    return failure(error);
  }
}

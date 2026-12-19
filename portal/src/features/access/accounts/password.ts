import { randomInt } from "node:crypto";

/** Uten tegn som forveksles når passordet leses fra papir eller skjerm (0/O, 1/l/I). */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const GROUPS = 3;
const GROUP_LENGTH = 4;

export const MIN_PASSWORD_LENGTH = 10;

/** Engangspassord, f.eks. «kq7m-x2ph-9dtw» (ca. 59 biter). */
export function generateTemporaryPassword(): string {
  const groups: string[] = [];
  for (let group = 0; group < GROUPS; group += 1) {
    let part = "";
    for (let index = 0; index < GROUP_LENGTH; index += 1) {
      part += ALPHABET[randomInt(ALPHABET.length)];
    }
    groups.push(part);
  }
  return groups.join("-");
}

export type PasswordProblem = "too_short" | "mismatch" | "same_as_temporary";

export function validateNewPassword(input: {
  password: string;
  confirmation: string;
  currentPassword?: string;
}): PasswordProblem | null {
  if (input.password.length < MIN_PASSWORD_LENGTH) return "too_short";
  if (input.password !== input.confirmation) return "mismatch";
  if (input.currentPassword && input.password === input.currentPassword) {
    return "same_as_temporary";
  }
  return null;
}

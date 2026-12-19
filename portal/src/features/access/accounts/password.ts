export const MIN_PASSWORD_LENGTH = 10;

export type PasswordProblem = "too_short" | "mismatch" | "same_as_current";

export function validateNewPassword(input: {
  password: string;
  confirmation: string;
  currentPassword?: string;
}): PasswordProblem | null {
  if (input.password.length < MIN_PASSWORD_LENGTH) return "too_short";
  if (input.password !== input.confirmation) return "mismatch";
  if (input.currentPassword && input.password === input.currentPassword) {
    return "same_as_current";
  }
  return null;
}

import type { ReactNode } from "react";

export type NoticeTone = "success" | "danger" | "warning" | "info";

/**
 * Melding på siden etter en handling, eller noe brukeren må vite før hen går
 * videre. Feil leses opp med én gang, resten når skjermleseren er ledig.
 * Feil som hører til ett felt, skal ha `ds-validation-message` ved feltet.
 */
export function Notice({
  children,
  role,
  tone,
}: Readonly<{
  children: ReactNode;
  role?: "alert" | "note" | "status";
  tone: NoticeTone;
}>) {
  return (
    <div
      className="ds-alert"
      data-color={tone}
      role={role ?? (tone === "danger" ? "alert" : "status")}
    >
      {children}
    </div>
  );
}

"use client";

import type { ReactNode } from "react";

/**
 * Henter rapporten på nytt når et filter endres. Bytter nivå eller år, nulles
 * filtrene under, siden stedene og kursene er andre. Uten JavaScript virker
 * «Vis»-knappen.
 */
export function FilterForm({
  children,
  className,
}: Readonly<{ children: ReactNode; className: string }>) {
  return (
    <form
      className={className}
      method="get"
      onChange={(event) => {
        const form = event.currentTarget;
        const changed = (event.target as EventTarget as HTMLInputElement).name;
        const clear =
          changed === "niva"
            ? ["ar", "sted", "kurs"]
            : changed === "ar"
              ? ["sted", "kurs"]
              : changed === "sted"
                ? ["kurs"]
                : [];
        for (const name of clear) {
          const field = form.elements.namedItem(name);
          if (field instanceof HTMLSelectElement) field.value = "";
        }
        form.requestSubmit();
      }}
    >
      {children}
    </form>
  );
}

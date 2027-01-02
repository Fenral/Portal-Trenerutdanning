"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";

import { savePhoneAction } from "./phone-actions";
import styles from "./phone.module.css";

/** Fast plass for eget mobilnummer: Hjelp, som e-posten om nytt kurs nevner. */
export function PhoneSettings({ phone }: Readonly<{ phone: string }>) {
  const [state, action, pending] = useActionState(savePhoneAction, {
    status: "idle",
    message: null,
    value: phone,
  });
  return (
    <section
      aria-labelledby="kontakt-title"
      className={styles.settings}
      id="kontakt"
    >
      <h2 id="kontakt-title">Kontaktinfo</h2>
      <form action={action} className={styles.form}>
        <TextField
          autoComplete="tel"
          defaultValue={state.value}
          error={state.status === "error" ? state.message : undefined}
          hint="Deltakerne på kursene dine ser mobilnummeret og e-posten din."
          key={state.value}
          label="Mobil"
          name="phone"
          type="tel"
        />
        <Button disabled={pending} type="submit">
          Lagre
        </Button>
      </form>
      <p aria-live="polite">{state.status === "saved" ? state.message : ""}</p>
    </section>
  );
}

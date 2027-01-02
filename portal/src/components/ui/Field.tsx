import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

/**
 * Alle skjemafelt i portalen. En side skriver aldri `<input>`, `<select>` eller
 * `<textarea>` selv, og gir aldri feltet farge, ramme eller skrift. Da ser
 * feltene like ut, og ledetekst, hjelpetekst og feil er koblet til feltet for
 * skjermlesere hver gang. `design-system-guard.test.ts` passer på det.
 */
type FieldProps = Readonly<{
  label: ReactNode;
  /** Ledeteksten leses bare opp. For søk og filtre som forklarer seg selv. */
  hideLabel?: boolean;
  /** Kort hjelp under feltet. */
  hint?: ReactNode;
  /** Hva som er galt, og hva man gjør. Feltet merkes som ugyldig. */
  error?: ReactNode;
  /** Plassering i skjemaet (bredde, kolonne). Aldri utseende. */
  fieldClassName?: string;
}>;

type ControlProps = Readonly<{
  id?: string;
  "aria-describedby"?: string;
}>;

function useField(
  { label, hideLabel, hint, error, fieldClassName }: FieldProps,
  { id: ownId, "aria-describedby": describedBy }: ControlProps,
) {
  const generated = useId();
  const id = ownId ?? generated;
  const hintId = hint ? `${id}-hjelp` : undefined;
  const errorId = error ? `${id}-feil` : undefined;
  const description = [describedBy, hintId, errorId].filter(Boolean).join(" ");

  return {
    control: {
      id,
      "aria-describedby": description || undefined,
      ...(error ? { "aria-invalid": true } : {}),
    },
    wrap: (control: ReactNode) => (
      <div className={["ds-field", fieldClassName].filter(Boolean).join(" ")}>
        <label
          className={hideLabel ? "nivaa-sr-only" : "ds-label"}
          htmlFor={id}
        >
          {label}
        </label>
        {control}
        {hint ? (
          <p data-field="description" id={hintId}>
            {hint}
          </p>
        ) : null}
        {error ? (
          <p className="ds-validation-message" id={errorId} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    ),
  };
}

export function TextField({
  label,
  hideLabel,
  hint,
  error,
  fieldClassName,
  type = "text",
  ...props
}: FieldProps & Omit<ComponentPropsWithRef<"input">, "className">) {
  const field = useField(
    { label, hideLabel, hint, error, fieldClassName },
    props,
  );
  return field.wrap(
    <input
      {...props}
      {...field.control}
      className={type === "file" ? undefined : "ds-input"}
      type={type}
    />,
  );
}

export function TextareaField({
  label,
  hideLabel,
  hint,
  error,
  fieldClassName,
  ...props
}: FieldProps & Omit<ComponentPropsWithRef<"textarea">, "className">) {
  const field = useField(
    { label, hideLabel, hint, error, fieldClassName },
    props,
  );
  return field.wrap(
    <textarea {...props} {...field.control} className="ds-input" />,
  );
}

export function SelectField({
  label,
  hideLabel,
  hint,
  error,
  fieldClassName,
  ...props
}: FieldProps & Omit<ComponentPropsWithRef<"select">, "className">) {
  const field = useField(
    { label, hideLabel, hint, error, fieldClassName },
    props,
  );
  return field.wrap(
    <select {...props} {...field.control} className="ds-input" />,
  );
}

/** Avkryssing eller ett valg av flere. Hele linjen er trykkflaten. */
export function ChoiceField({
  children,
  fieldClassName,
  type = "checkbox",
  ...props
}: Readonly<{ children: ReactNode; fieldClassName?: string }> &
  Omit<ComponentPropsWithRef<"input">, "children" | "className" | "type"> & {
    type?: "checkbox" | "radio";
  }) {
  return (
    <label
      className={["nivaa-check", fieldClassName].filter(Boolean).join(" ")}
    >
      <input {...props} className="ds-input" type={type} />
      {children}
    </label>
  );
}

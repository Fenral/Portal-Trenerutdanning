import styles from "./ContactLinks.module.css";

/** Navn med mobil og e-post som kan trykkes på. */
export function ContactLinks({
  name,
  phone,
  email,
}: Readonly<{ name: string; phone: string | null; email: string | null }>) {
  return (
    <span className={styles.person}>
      <span>{name}</span>
      {phone ? (
        <a
          aria-label={`Ring ${name}, ${phone}`}
          href={`tel:${phone.replace(/\s+/g, "")}`}
        >
          {phone}
        </a>
      ) : null}
      {email ? (
        <a
          aria-label={`Send e-post til ${name}, ${email}`}
          href={`mailto:${email}`}
        >
          {email}
        </a>
      ) : null}
    </span>
  );
}

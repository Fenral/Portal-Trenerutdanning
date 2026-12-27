import type { ReactNode } from "react";

import { HELP_CONTENT } from "@/features/guide/help";
import type { GuideRole } from "@/features/guide/steps";

import styles from "./HelpPage.module.css";
import { StartTourButton } from "./StartTourButton";

/** Hjelp og ordliste for én rolle. Innholdet står i features/guide/help.ts. */
export function HelpPage({
  role,
  settings,
}: Readonly<{
  role: GuideRole;
  /** Egne valg øverst på siden, som varsler på e-post. */
  settings?: ReactNode;
}>) {
  const content = HELP_CONTENT[role];

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <h1>{content.title}</h1>
        <p className={styles.lead}>{content.lead}</p>
      </header>

      {settings}

      <div className={styles.layout}>
        <nav aria-labelledby="help-toc" className={styles.toc}>
          <h2 id="help-toc">Innhold</h2>
          <ol>
            {content.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
              </li>
            ))}
          </ol>
          <div className={styles.tour}>
            <p>Vil du se menyen forklart steg for steg?</p>
            <StartTourButton />
          </div>
        </nav>

        <article className={styles.article}>
          {content.sections.map((section) => {
            const terms = section.entries.filter((entry) => entry.term);
            const paragraphs = section.entries.filter((entry) => !entry.term);
            return (
              <section
                aria-labelledby={`${section.id}-title`}
                className={styles.section}
                id={section.id}
                key={section.id}
              >
                <h2 id={`${section.id}-title`}>{section.title}</h2>
                {paragraphs.map((entry) => (
                  <p key={entry.text}>{entry.text}</p>
                ))}
                {terms.length > 0 ? (
                  <dl>
                    {terms.map((entry) => (
                      <div key={entry.term}>
                        <dt>{entry.term}</dt>
                        <dd>{entry.text}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
            );
          })}
        </article>
      </div>
    </main>
  );
}

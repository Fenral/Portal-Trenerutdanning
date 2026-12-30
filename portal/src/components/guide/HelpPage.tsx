import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { HELP_CONTENT } from "@/features/guide/help";
import type { GuideRole } from "@/features/guide/steps";

import styles from "./HelpPage.module.css";
import { StartTourButton } from "./StartTourButton";

/** Sidenavn i teksten blir lenker, så et klikk går rett til siden. */
function linkPages(text: string, pages: Readonly<Record<string, string>>) {
  const names = Object.keys(pages).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<!\\p{L})(${names.join("|")})(?![\\p{L}-])`,
    "u",
  );
  const linked = new Set<string>();
  return text.split(pattern).map((part, index) => {
    const href = index % 2 === 1 ? pages[part] : undefined;
    if (!href || linked.has(href)) {
      return <Fragment key={index}>{part}</Fragment>;
    }
    linked.add(href);
    return (
      <Link href={href} key={index}>
        {part}
      </Link>
    );
  });
}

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
                  <p key={entry.text}>{linkPages(entry.text, content.pages)}</p>
                ))}
                {terms.length > 0 ? (
                  <dl>
                    {terms.map((entry) => (
                      <div key={entry.term}>
                        <dt>
                          {content.pages[entry.term ?? ""] ? (
                            <Link
                              className="nivaa-text-link"
                              href={content.pages[entry.term ?? ""]}
                            >
                              {entry.term}
                            </Link>
                          ) : (
                            entry.term
                          )}
                        </dt>
                        <dd>{linkPages(entry.text, content.pages)}</dd>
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

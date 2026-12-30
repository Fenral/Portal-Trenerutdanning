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

/**
 * Hjelp og ordliste for én rolle. Innholdet står i features/guide/help.ts.
 *
 * Siden viser bare spørsmålene. Svaret ligger ett klikk inn, så siden holder
 * seg under 40 ord før noe er åpnet.
 */
export function HelpPage({
  role,
  settings,
  pageHref,
}: Readonly<{
  role: GuideRole;
  /** Egne valg øverst på siden, som varsler på e-post. */
  settings?: ReactNode;
  /**
   * Retter en lenke til leserens eget kurs, eller fjerner den (null) når
   * leseren ikke har siden. Uten denne lenkes alle sidene som de står.
   */
  pageHref?: (href: string) => string | null;
}>) {
  const content = HELP_CONTENT[role];
  const pages = Object.fromEntries(
    Object.entries(content.pages).flatMap(([name, href]) => {
      const target = pageHref ? pageHref(href) : href;
      return target ? [[name, target]] : [];
    }),
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <h1>{content.title}</h1>
      </header>

      {settings}

      <div className={styles.article}>
        {content.sections.map((section) => {
          const terms = section.entries.filter((entry) => entry.term);
          const paragraphs = section.entries.filter((entry) => !entry.term);
          return (
            <details className={styles.section} key={section.id}>
              <summary>
                <h2 id={`${section.id}-title`}>{section.title}</h2>
              </summary>
              {/* Ankeret står inne i folden, så en lenke hit åpner den. */}
              <div className={styles.answer} id={section.id}>
                {paragraphs.map((entry) => (
                  <p key={entry.text}>{linkPages(entry.text, pages)}</p>
                ))}
                {terms.length > 0 ? (
                  <dl>
                    {terms.map((entry) => (
                      <div key={entry.term}>
                        <dt>
                          {pages[entry.term ?? ""] ? (
                            <Link
                              className="nivaa-text-link"
                              href={pages[entry.term ?? ""]}
                            >
                              {entry.term}
                            </Link>
                          ) : (
                            entry.term
                          )}
                        </dt>
                        <dd>{linkPages(entry.text, pages)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
            </details>
          );
        })}
      </div>

      <div className={styles.tour}>
        <StartTourButton />
      </div>
    </main>
  );
}

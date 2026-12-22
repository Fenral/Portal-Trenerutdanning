import Link from "next/link";

import { loadContentCatalog } from "@/features/content/editor-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Innholdsbibliotek"),
};

export const dynamic = "force-dynamic";

export default async function ContentCatalogPage() {
  const catalog = await loadContentCatalog(await createSupabaseServerClient());

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <h1>Innhold</h1>
        </div>
      </header>

      <ul aria-label="Innholdsbibliotek" className="nivaa-row-list">
        {catalog.map((item) => (
          <li key={item.id}>
            <Link
              className={`nivaa-row-button ${styles.catalogRow}`}
              href={`/editor/content/${item.id}`}
            >
              <strong>{item.heading}</strong>
              {item.heading.trim() === item.title.trim() ? null : (
                <span>{item.title}</span>
              )}
              {item.publishedRevision ? null : <span>Ikke publisert</span>}
              <svg aria-hidden="true" viewBox="0 0 16 16">
                <path d="m6 3.5 4.5 4.5L6 12.5" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

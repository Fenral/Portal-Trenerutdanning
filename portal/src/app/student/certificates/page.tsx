import Image from "next/image";
import type { CSSProperties } from "react";

import { CertificateCelebration } from "@/features/completion/CertificateCelebration";
import {
  type CertificateRecord,
  ensureDiplomaStored,
} from "@/features/completion/diploma-storage";
import {
  buildDiplomaContent,
  diplomaTemplateForCourse,
} from "@/features/completion/generate-diploma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Mine diplomer"),
};

/* Forhåndsvisningen bruker samme mal og samme koordinater som PDF-en
   (generate-diploma.ts), regnet om til prosent av en A4-side. */
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

function percentFromTop(baselineY: number) {
  return `${(((A4_HEIGHT - baselineY) / A4_HEIGHT) * 100).toFixed(2)}%`;
}

function DiplomaPreview({
  certificate,
}: Readonly<{ certificate: CertificateRecord }>) {
  const template = diplomaTemplateForCourse(certificate.course_title);
  const content = buildDiplomaContent({
    templateVersion: certificate.template_version,
    displayName: certificate.display_name,
    courseTitle: certificate.course_title,
    completedOn: certificate.completed_on,
    certificateNumber: certificate.certificate_number,
  });
  const style = {
    "--diploma-name-top": percentFromTop(template.recipientY),
    "--diploma-date-top": percentFromTop(template.completedDateY),
    "--diploma-name-length": Math.max(content.recipient.length, 1),
    "--diploma-page-width": A4_WIDTH,
  } as CSSProperties;

  return (
    <figure className={styles.preview} style={style}>
      <Image
        alt={`NGF-diplom for Trener ${template.level}`}
        className={styles.template}
        height={2339}
        sizes="(max-width: 40rem) 100vw, 22rem"
        src={`/diplomas/${template.filename}`}
        width={1654}
      />
      <span className={styles.recipient}>{content.recipient}</span>
      <span className={styles.date}>{content.completedDate}</span>
    </figure>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("nb-NO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}

export default async function CertificatesPage() {
  const client = await createSupabaseServerClient();
  const certificates = await client
    .from("certificates")
    .select(
      "id,course_run_id,certificate_number,template_version,display_name,course_title,completed_on,storage_path,sha256",
    )
    .order("completed_on", { ascending: false });

  if (certificates.error) throw new Error(certificates.error.message);

  const rows = (certificates.data ?? []) as CertificateRecord[];
  const adminClient = createSupabaseAdminClient();
  const diplomas = await Promise.all(
    rows.map(async (certificate) => {
      const stored = await ensureDiplomaStored(adminClient, certificate);
      const signedUrl = await client.storage
        .from("certificates")
        .createSignedUrl(stored.path, 60 * 15, {
          download: `Diplom-${certificate.certificate_number}.pdf`,
        });
      if (signedUrl.error) throw new Error(signedUrl.error.message);

      return { certificate, url: signedUrl.data.signedUrl };
    }),
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>Dokumentasjon</span>
        <h1>Mine diplomer</h1>
        <p>Fullførte trenerutdanninger samles her og kan lastes ned på nytt.</p>
      </header>

      {diplomas[0] ? (
        <CertificateCelebration
          certificateId={diplomas[0].certificate.id}
          displayName={diplomas[0].certificate.display_name}
        />
      ) : null}

      {diplomas.length === 0 ? (
        <section className={styles.emptyState}>
          <span aria-hidden="true">◇</span>
          <h2>Veggen venter på ditt første diplom</h2>
          <p>Diplomet kommer hit automatisk når alle kurskrav er godkjent.</p>
        </section>
      ) : (
        <section aria-label="Diplomveggen" className={styles.wall}>
          {diplomas.map(({ certificate, url }) => (
            <article className={styles.certificate} key={certificate.id}>
              <DiplomaPreview certificate={certificate} />
              <div className={styles.details}>
                <h2>{certificate.course_title}</h2>
                <dl>
                  <div>
                    <dt>Fullført</dt>
                    <dd>{formatDate(certificate.completed_on)}</dd>
                  </div>
                  <div>
                    <dt>Diplomnr.</dt>
                    <dd>{certificate.certificate_number}</dd>
                  </div>
                </dl>
                <a className="nivaa-button nivaa-button--primary" href={url}>
                  Last ned PDF
                </a>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

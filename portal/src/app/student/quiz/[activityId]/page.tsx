import { randomUUID } from "node:crypto";

import Link from "next/link";
import { notFound } from "next/navigation";

import {
  loadLatestStudentQuizAttempt,
  loadStudentQuiz,
} from "@/features/assessment/quiz";
import { themeHref } from "@/features/learning/activity-links";
import { BackIcon } from "@/features/learning/icons";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { submitQuizAction } from "./actions";
import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Kunnskapsprøve"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ activityId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

const dateTimeFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export default async function StudentQuizPage({
  params,
  searchParams,
}: PageProps) {
  const [{ activityId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();

  let quiz;

  try {
    quiz = await loadStudentQuiz(client, activityId);
  } catch {
    notFound();
  }

  const latestAttempt = await loadLatestStudentQuizAttempt(
    client,
    quiz.enrollmentId,
    quiz.quizDefinitionId,
  );
  const retryAt = quiz.nextAttemptAt ? new Date(quiz.nextAttemptAt) : null;
  const retryDelayed = Boolean(
    retryAt && Number.isFinite(retryAt.getTime()) && retryAt > new Date(),
  );
  // Kontrollspørsmål til et pensumtema er ikke kursets avsluttende prøve.
  const activityType = await client
    .from("activities")
    .select("activity_type, module_id")
    .eq("id", activityId)
    .maybeSingle();
  // Tilbake går til temaet quizen hører til, ikke til toppen av løpet.
  const moduleId = activityType.data?.module_id as string | undefined;
  const backHref = moduleId
    ? themeHref(quiz.courseRunId, moduleId)
    : `/student/courses/${quiz.courseRunId}`;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href={backHref}>
        <BackIcon />
        {moduleId ? "Temaet" : "Pensum"}
      </Link>

      <header className={styles.hero}>
        <div>
          <h1>{quiz.title}</h1>
        </div>
      </header>

      {latestAttempt ? (
        <section
          className={styles.result}
          data-passed={latestAttempt.passed}
          aria-labelledby="result-title"
        >
          <div>
            <h2 id="result-title">
              {latestAttempt.passed ? "Bestått" : "Ikke bestått"}
            </h2>
            <p>
              {latestAttempt.earned} av {latestAttempt.possible} riktige ·{" "}
              {latestAttempt.percent} %
            </p>
          </div>
        </section>
      ) : null}

      {query.notice === "incomplete" ? (
        <p className={styles.notice} role="alert">
          Svar på alle spørsmålene før du leverer.
        </p>
      ) : null}
      {query.notice === "error" ? (
        <p className={styles.notice} role="alert">
          Forsøket kunne ikke registreres. Last siden på nytt og prøv igjen.
        </p>
      ) : null}

      <div className={styles.layout}>
        <form action={submitQuizAction} className={styles.quizForm}>
          <input name="activityId" type="hidden" value={quiz.activityId} />
          <input name="enrollmentId" type="hidden" value={quiz.enrollmentId} />
          <input name="idempotencyKey" type="hidden" value={randomUUID()} />

          <ol className={styles.questionList}>
            {quiz.questions.map((question, index) => (
              <li key={question.id}>
                <fieldset className={styles.question}>
                  <legend>
                    {index + 1}. {question.prompt}
                  </legend>
                  <div className={styles.options}>
                    {question.options.map((option) => (
                      <label className={styles.option} key={option.id}>
                        <input
                          disabled={retryDelayed}
                          name={`answer:${question.id}`}
                          required
                          type="radio"
                          value={option.id}
                        />
                        <span aria-hidden="true" className={styles.radioMark} />
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </li>
            ))}
          </ol>

          <footer className={styles.submitBar}>
            <button
              className="nivaa-button nivaa-button--primary"
              disabled={retryDelayed}
              type="submit"
            >
              Lever
            </button>
          </footer>
        </form>

        <aside className={styles.aside} aria-label="Rammer for prøven">
          <section>
            <dl>
              <div>
                <dt>Bestått</dt>
                <dd>{quiz.passPercent} %</dd>
              </div>
              <div>
                <dt>Forsøk</dt>
                <dd>
                  {quiz.attemptsUsed}
                  {quiz.maxAttempts === null ? "" : ` av ${quiz.maxAttempts}`}
                </dd>
              </div>
            </dl>
          </section>

          {retryDelayed && retryAt ? (
            <p className={styles.attemptStatus} role="status">
              Nytt forsøk {dateTimeFormatter.format(retryAt)}
            </p>
          ) : quiz.retryDelayHours > 0 ? (
            <p className={styles.attemptStatus}>
              {quiz.retryDelayHours} t ventetid mellom forsøk
            </p>
          ) : null}
        </aside>
      </div>
    </main>
  );
}

import { randomUUID } from "node:crypto";

import Link from "next/link";
import { notFound } from "next/navigation";

import { loadStudentQuiz } from "@/features/assessment/quiz";
import { pensumHref } from "@/features/learning/activity-links";
import { BackIcon } from "@/features/learning/icons";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { submitQuizAction } from "./actions";
import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Kontrollspørsmål"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ activityId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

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

  // Ingen prøve (Sivert 29.12.2026): alle svarene må være riktige, men bare de
  // som ble feil, tas på nytt, og det vises ingen poengsum.
  // Den som har fullført kurset, har fullført alt og svarer ikke på nytt.
  const closed = quiz.completed || quiz.enrollmentStatus === "completed";
  const correct = quiz.questions.filter((question) => question.answerCorrect);
  const open = quiz.questions.filter((question) => !question.answerCorrect);
  const retrying = open.some((question) => question.answer !== null);
  const activity = await client
    .from("activities")
    .select("module_id")
    .eq("id", activityId)
    .maybeSingle();
  // Tilbake går til temaet quizen hører til, ikke til toppen av løpet.
  const moduleId = activity.data?.module_id as string | undefined;
  const backHref = pensumHref(quiz.courseRunId, moduleId);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href={backHref}>
        <BackIcon />
        Læringsløp
      </Link>

      <header className={styles.hero}>
        <div>
          <h1>{quiz.title}</h1>
        </div>
      </header>

      {closed ? (
        <section className={styles.result} data-passed="true" role="status">
          <h2>Fullført</h2>
        </section>
      ) : retrying ? (
        <section className={styles.result} role="status">
          <h2>Prøv {open.length === 1 ? "dette" : "disse"} på nytt</h2>
        </section>
      ) : null}

      {query.notice === "incomplete" ? (
        <p className={styles.notice} role="alert">
          Svar på alle spørsmålene.
        </p>
      ) : null}
      {query.notice === "error" ? (
        <p className={styles.notice} role="alert">
          Svarene ble ikke lagret. Last siden på nytt og prøv igjen.
        </p>
      ) : null}

      {closed ? null : (
        <form action={submitQuizAction} className={styles.quizForm}>
          <input name="activityId" type="hidden" value={quiz.activityId} />
          <input name="enrollmentId" type="hidden" value={quiz.enrollmentId} />
          <input name="idempotencyKey" type="hidden" value={randomUUID()} />
          {correct.map((question) => (
            <input
              key={question.id}
              name={`answer:${question.id}`}
              type="hidden"
              value={question.answer ?? ""}
            />
          ))}

          <ol className={styles.questionList}>
            {open.map((question) => {
              const previous = question.options.find(
                (option) => option.id === question.answer,
              );
              return (
                <li key={question.id}>
                  <fieldset className={styles.question}>
                    <legend>
                      {quiz.questions.indexOf(question) + 1}. {question.prompt}
                    </legend>
                    {previous ? (
                      <p className={styles.previous}>
                        Ikke riktig: {previous.label}
                      </p>
                    ) : null}
                    <div className={styles.options}>
                      {question.options.map((option) => (
                        <label className={styles.option} key={option.id}>
                          <input
                            name={`answer:${question.id}`}
                            required
                            type="radio"
                            value={option.id}
                          />
                          <span
                            aria-hidden="true"
                            className={styles.radioMark}
                          />
                          <span>{option.label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ol>

          <footer className={styles.submitBar}>
            <button
              className="nivaa-button nivaa-button--primary"
              type="submit"
            >
              Sjekk<span className="nivaa-sr-only"> svarene</span>
            </button>
          </footer>
        </form>
      )}
    </main>
  );
}

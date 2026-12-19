"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Upload } from "tus-js-client";

import {
  SIGNATURE_BYTES,
  matchesDeclaredType,
  mimeTypeForFilename,
} from "@/lib/files/scan-upload";

import {
  beginAssignmentUploadAction,
  finishAssignmentUploadAction,
  refreshUploadTokenAction,
  type BeginUploadResult,
} from "./actions";
import styles from "./page.module.css";

type Props = Readonly<{
  activityId: string;
  enrollmentId: string;
  firstVersion: boolean;
  maxBytes: number;
}>;

type Target = NonNullable<Extract<BeginUploadResult, { ok: true }>["target"]>;

// Lagringen krever biter på nøyaktig 6 MB for opplasting som kan gjenopptas.
const CHUNK_BYTES = 6 * 1024 * 1024;
const TOKEN_MAX_AGE_MS = 10 * 60 * 1000;

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} GB`;
  }
  return `${Math.max(1, Math.round(bytes / (1024 * 1024))).toLocaleString("nb-NO")} MB`;
}

function uploadFile(
  file: File,
  mimeType: string,
  target: Target,
  onProgress: (fraction: number) => void,
): Promise<void> {
  let token = target.accessToken;
  let tokenFetchedAt = Date.now();

  return new Promise((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: target.endpoint,
      chunkSize: CHUNK_BYTES,
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      // Hver opplasting har sin egen sti, så en gammel, halvferdig
      // opplasting skal aldri plukkes opp igjen.
      storeFingerprintForResuming: false,
      metadata: {
        bucketName: target.bucket,
        objectName: target.path,
        contentType: mimeType,
        cacheControl: "3600",
      },
      headers: { apikey: target.apiKey, "x-upsert": "false" },
      async onBeforeRequest(request) {
        if (Date.now() - tokenFetchedAt > TOKEN_MAX_AGE_MS) {
          const fresh = await refreshUploadTokenAction();
          if (fresh) {
            token = fresh;
            tokenFetchedAt = Date.now();
          }
        }
        request.setHeader("authorization", `Bearer ${token}`);
      },
      onProgress(sent, total) {
        onProgress(total > 0 ? sent / total : 0);
      },
      onError: reject,
      onSuccess: () => resolve(),
    });
    upload.start();
  });
}

export function AssignmentUploadForm({
  activityId,
  enrollmentId,
  firstVersion,
  maxBytes,
}: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [phase, setPhase] = useState<"idle" | "uploading" | "checking">("idle");
  const busy = phase !== "idle";
  const path = `/student/assignments/${activityId}`;

  function finish(notice: string) {
    setPhase("idle");
    setProgress(null);
    router.replace(`${path}?notice=${notice}`);
    router.refresh();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const file = fileInput.current?.files?.[0];
    const note = String(new FormData(form).get("note") ?? "");

    if (!file || file.size === 0) return finish("file-required");
    if (file.size > maxBytes) return finish("file-size");

    // Noen nettlesere oppgir ingen type; da går vi etter filendingen.
    const mimeType = file.type || mimeTypeForFilename(file.name) || "";
    const head = new Uint8Array(
      await file.slice(0, SIGNATURE_BYTES).arrayBuffer(),
    );
    if (!matchesDeclaredType(file.name, mimeType, head)) {
      return finish("file-type");
    }

    setPhase("uploading");
    setProgress(0);

    try {
      const begun = await beginAssignmentUploadAction({
        filename: file.name,
        mimeType,
        byteSize: file.size,
        headHex: Array.from(head, (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(""),
      });
      if (!begun.ok) return finish(begun.notice);

      if (begun.target) {
        await uploadFile(file, mimeType, begun.target, setProgress);
      }

      setPhase("checking");
      const result = await finishAssignmentUploadAction({
        assetId: begun.assetId,
        activityId,
        enrollmentId,
        note,
      });
      if (!result.ok) return finish(result.notice);

      form.reset();
      finish("submitted");
    } catch {
      finish("upload-failed");
    }
  }

  const percent = progress === null ? 0 : Math.round(progress * 100);

  return (
    <form className={styles.uploadForm} onSubmit={handleSubmit}>
      <div>
        <p className={styles.eyebrow}>
          {firstVersion ? "Lever oppgaven" : "Ny versjon"}
        </p>
        <h2>
          {firstVersion ? "Last opp dokumentet" : "Last opp utbedret dokument"}
        </h2>
      </div>
      <label className={styles.fileField}>
        <span>Velg dokument</span>
        <input
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.mp4,.mov"
          disabled={busy}
          name="document"
          ref={fileInput}
          required
          type="file"
        />
        <small>
          PDF, Word, Excel, PowerPoint, bilde (JPG, PNG) eller video (MP4, MOV).
          Inntil {formatSize(maxBytes)}.
        </small>
      </label>
      <label className={styles.textField}>
        <span>Merknad til lærer</span>
        <textarea
          disabled={busy}
          maxLength={2000}
          name="note"
          placeholder="Kort beskjed om det du leverer"
          rows={4}
        />
      </label>
      {busy ? (
        <div className={styles.progress} role="status">
          <progress
            aria-label="Opplasting"
            max={100}
            value={phase === "checking" ? 100 : percent}
          />
          <span>
            {phase === "checking"
              ? "Kontrollerer fila …"
              : `Laster opp … ${percent} %. Ikke lukk siden.`}
          </span>
        </div>
      ) : null}
      <button
        className="nivaa-button nivaa-button--primary"
        disabled={busy}
        type="submit"
      >
        {firstVersion ? "Send inn" : "Send inn på nytt"}
      </button>
    </form>
  );
}

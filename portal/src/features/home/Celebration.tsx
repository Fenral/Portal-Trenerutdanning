"use client";

import { useEffect, useRef } from "react";

import { DEMO_CELEBRATION_COOKIE } from "@/features/demo/phase";

import styles from "./Celebration.module.css";

/** Golfforbundets farger pluss hvitt, så konfettien synes på lys flate. */
const COLORS = ["#c40044", "#b59e5c", "#333f48", "#8fd3e8", "#ffffff"];
const PIECES = 160;
const DURATION_MS = 4200;

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  color: string;
};

function seenKey(userKey: string, courseRunId: string): string {
  return `nivaa-feiring:${userKey}:${courseRunId}`;
}

/** Demoen ber om å vise feiringen igjen (satt av /test-login). */
function takeDemoReplay(): boolean {
  const wanted = document.cookie
    .split("; ")
    .some((part) => part === `${DEMO_CELEBRATION_COOKIE}=1`);
  if (wanted) {
    document.cookie = `${DEMO_CELEBRATION_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
  }
  return wanted;
}

function launch(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);

  // To kanoner fra nedre hjørner, skrått inn mot midten.
  const pieces: Piece[] = Array.from({ length: PIECES }, (_, index) => {
    const fromLeft = index % 2 === 0;
    const angle = (fromLeft ? -60 : -120) + (Math.random() - 0.5) * 40;
    const speed = 9 + Math.random() * 9;
    return {
      x: fromLeft ? 0 : width,
      y: height * 0.9,
      vx: Math.cos((angle * Math.PI) / 180) * speed,
      vy: Math.sin((angle * Math.PI) / 180) * speed,
      size: 6 + Math.random() * 6,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: COLORS[index % COLORS.length],
    };
  });

  const start = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    const elapsed = now - start;
    context.clearRect(0, 0, width, height);
    const fade = Math.max(
      0,
      1 - Math.max(0, elapsed - DURATION_MS * 0.7) / (DURATION_MS * 0.3),
    );
    for (const piece of pieces) {
      piece.vy += 0.25;
      piece.vx *= 0.99;
      piece.x += piece.vx;
      piece.y += piece.vy;
      piece.angle += piece.spin;
      context.save();
      context.globalAlpha = fade;
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.fillStyle = piece.color;
      context.strokeStyle = "rgba(51, 63, 72, 0.35)";
      context.lineWidth = 0.5;
      context.fillRect(
        -piece.size / 2,
        -piece.size / 4,
        piece.size,
        piece.size / 2,
      );
      context.strokeRect(
        -piece.size / 2,
        -piece.size / 4,
        piece.size,
        piece.size / 2,
      );
      context.restore();
    }
    if (elapsed < DURATION_MS) frame = requestAnimationFrame(draw);
    else context.clearRect(0, 0, width, height);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

/**
 * Konfetti første gang deltakeren åpner Hjem for et fullført kurs (Sivert
 * 20.12.2026). Husket per bruker og kurs i nettleseren. Med «redusert
 * bevegelse» vises ingen animasjon; gratulasjonen står uansett på siden.
 */
export function Celebration({
  courseRunId,
  userKey,
}: Readonly<{ courseRunId: string; userKey: string }>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const key = seenKey(userKey, courseRunId);
    const replay = takeDemoReplay();
    let seen = false;
    try {
      seen = window.localStorage.getItem(key) === "1";
      window.localStorage.setItem(key, "1");
    } catch {
      // Uten lagring vises feiringen, men bare denne gangen.
    }
    if (seen && !replay) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!canvasRef.current) return;
    return launch(canvasRef.current);
  }, [courseRunId, userKey]);

  // Lerretet er tomt og tar ikke imot klikk når ingenting animeres.
  return (
    <canvas aria-hidden="true" className={styles.canvas} ref={canvasRef} />
  );
}

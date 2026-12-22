/**
 * Tegnede ikoner for læringsløpet, i én strek (1,75 px på 20-rutenett).
 * Alle er dekor: teksten ved siden av bærer betydningen.
 */
import type { ReactNode } from "react";

type IconProps = Readonly<{ className?: string }>;

function Svg({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.75"
      viewBox="0 0 20 20"
      width="20"
    >
      {children}
    </svg>
  );
}

export function CheckIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M5 10.5l3.2 3.2L15 6.8" />
    </Svg>
  );
}

export function ChevronIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M8 5l5 5-5 5" />
    </Svg>
  );
}

export function BackIcon({ className = "nivaa-back-icon" }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M16 10H4M9 5l-5 5 5 5" />
    </Svg>
  );
}

export function ExternalIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M7 13l7-7M8 6h6v6" />
    </Svg>
  );
}

export function LockIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <rect height="7" rx="1.5" width="10" x="5" y="9" />
      <path d="M7.5 9V7a2.5 2.5 0 015 0v2" />
    </Svg>
  );
}

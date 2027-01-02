"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Lenke til pensum som ligger utenfor portalen. Den går via portalens egen
 * «open»-rute, som registrerer at pensumet er åpnet og sender videre.
 *
 * Bevisst en vanlig <a>, ikke next/link: en forhåndslastet lenke ville
 * registrert pensumet som åpnet uten at deltakeren hadde trykket.
 */
export function PensumLink({
  ariaLabel,
  children,
  className,
  "data-variant": variant,
  href,
}: Readonly<{
  /** Må inneholde den synlige teksten (WCAG 2.5.3). */
  ariaLabel?: string;
  children: ReactNode;
  className?: string;
  "data-variant"?: string;
  href: string;
}>) {
  const router = useRouter();

  function refreshWhenBack() {
    // Pensumet åpnes i en ny fane, så denne siden står igjen med gammel
    // status. Hent den på nytt når deltakeren kommer tilbake hit.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", onVisible);
      router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.setTimeout(() => router.refresh(), 2500);
  }

  return (
    <a
      aria-label={ariaLabel}
      className={className}
      data-variant={variant}
      href={href}
      onClick={refreshWhenBack}
      rel="noopener"
      target="_blank"
    >
      {children}
    </a>
  );
}

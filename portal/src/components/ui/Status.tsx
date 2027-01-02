export type StatusTone = "success" | "warning" | "error" | "info" | "neutral";

const iconPaths: Readonly<Record<StatusTone, string>> = {
  success: "M4.5 10.2 8 13.5 15.5 5.8",
  warning: "M10 3.2 17 16H3L10 3.2Zm0 4.3v4.2m0 2.2v.1",
  error: "M10 3.2 17 16H3L10 3.2Zm0 4.3v4.2m0 2.2v.1",
  info: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0-7v4m0-7v.1",
  neutral: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z",
};

export function Status({
  tone,
  children,
  live = false,
}: Readonly<{
  tone: StatusTone;
  children: string;
  /**
   * Sett kun når statusen dukker opp som svar på en handling. En liste med
   * tjue rader som alle er live-regioner leses opp i sin helhet ved
   * sidelasting — derfor er dette opt-in og ikke standard.
   */
  live?: boolean;
}>) {
  return (
    <span
      className="ds-tag"
      data-color={tone === "error" ? "danger" : tone}
      role={live ? "status" : undefined}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20">
        <path d={iconPaths[tone]} />
      </svg>
      <span>{children}</span>
    </span>
  );
}

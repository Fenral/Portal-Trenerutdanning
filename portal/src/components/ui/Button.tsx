import type { ButtonHTMLAttributes, PropsWithChildren } from "react";

export type ButtonPriority = "primary" | "secondary" | "quiet";

/** Designsystemet.no kaller den stille knappen «tertiary». */
const variants = {
  primary: "primary",
  secondary: "secondary",
  quiet: "tertiary",
} as const;

export type ButtonProps = PropsWithChildren<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    priority?: ButtonPriority;
  }
>;

export function Button({
  priority = "secondary",
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  const classes = ["ds-button", className].filter(Boolean).join(" ");

  return (
    <button
      className={classes}
      data-variant={variants[priority]}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}

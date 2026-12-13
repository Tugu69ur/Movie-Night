import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "accent" | "light" | "surface" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  accent: "bg-accent text-accent-ink hover:bg-accent-strong",
  light: "bg-ink text-ground shadow-[0_10px_30px_rgb(0_0_0_/_0.35)] hover:bg-white",
  surface: "border border-border/80 bg-surface-raised/80 text-ink hover:bg-surface-hover",
  ghost: "text-ink-muted hover:bg-surface hover:text-ink",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs",
  md: "h-10 gap-2 px-4 text-sm",
  lg: "h-12 gap-2.5 px-6 text-sm",
};

/**
 * Shared button styling, exported as classes as well as a component so a `Link` can wear the
 * same affordance without being wrapped in a button — which is what produces a control that
 * looks focusable, is focusable, and then does nothing on Enter.
 */
export function buttonClasses(
  variant: ButtonVariant = "surface",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cn(
    "inline-flex items-center justify-center rounded-pill font-semibold whitespace-nowrap transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

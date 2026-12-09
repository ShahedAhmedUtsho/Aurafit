import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** The frame of every auth screen: optional icon, title, short text, content, footer line. */
export function AuthCard({
  icon: Icon,
  iconTone = "neutral",
  title,
  description,
  children,
  footer,
}: {
  icon?: LucideIcon;
  iconTone?: "neutral" | "success" | "error" | "brand";
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const tones = {
    neutral: "bg-muted text-muted-foreground",
    success: "bg-success/10 text-success",
    error: "bg-destructive/10 text-destructive",
    brand: "bg-primary/10 text-primary",
  };
  return (
    <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
      {Icon ? (
        <div
          className={`mb-5 flex size-12 items-center justify-center rounded-full ${tones[iconTone]}`}
        >
          <Icon className="size-6" aria-hidden="true" />
        </div>
      ) : null}
      <h1 className="text-2xl font-bold">{title}</h1>
      {description ? <div className="mt-2 text-muted-foreground">{description}</div> : null}
      {children ? <div className="mt-6">{children}</div> : null}
      {footer ? (
        <div className="mt-6 border-t pt-5 text-center text-sm text-muted-foreground">{footer}</div>
      ) : null}
    </div>
  );
}

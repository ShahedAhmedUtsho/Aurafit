import { cn } from "cn";
import { CircleCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** A message at the top of a form (errors from the server, or a success note). */
export function FormAlert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "success" | "info";
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "success" ? CircleCheck : TriangleAlert;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-lg border p-3 text-sm",
        tone === "error" && "border-destructive/30 bg-destructive/5 text-destructive",
        tone === "success" && "border-success/30 bg-success/5 text-success",
        tone === "info" && "border-border bg-muted text-foreground",
        className,
      )}
    >
      {tone !== "info" ? <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : null}
      <div className="grid gap-1">{children}</div>
    </div>
  );
}

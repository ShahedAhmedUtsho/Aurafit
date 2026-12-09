import type { ReactNode } from "react";

/** Layout for the privacy policy and terms (long-form text). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6 md:py-16">
      <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {updated}</p>
      <div
        role="note"
        className="mt-6 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm font-medium"
      >
        TODO: This is placeholder text, not a reviewed legal document. Replace it before AuraFit is
        opened to the public.
      </div>
      <div className="mt-8 grid gap-8 leading-relaxed [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-muted-foreground [&_section]:grid [&_section]:gap-3 [&_ul]:grid [&_ul]:gap-1 [&_ul]:text-muted-foreground">
        {children}
      </div>
    </article>
  );
}

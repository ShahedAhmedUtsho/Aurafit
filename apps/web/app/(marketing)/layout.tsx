import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Logo />
          </Link>
          <nav
            aria-label="Site"
            className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex"
          >
            <Link href="/#features" className="hover:text-foreground">
              Features
            </Link>
            <Link href="/#how-it-works" className="hover:text-foreground">
              How it works
            </Link>
            <Link href="/#suggestions" className="hover:text-foreground">
              The suggestions
            </Link>
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Button variant="ghost" asChild className="hidden sm:inline-flex">
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild>
              <Link href="/signup">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        {children}
      </main>

      <footer className="border-t bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-6">
          <div className="grid gap-2">
            <Logo className="text-base" />
            <p className="text-sm text-muted-foreground">
              A workout tracker for people who lift. © {new Date().getFullYear()} AuraFit.
            </p>
          </div>
          <nav aria-label="Legal" className="flex gap-6 text-sm text-muted-foreground">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:hidden"
            >
              Log in
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center rounded-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-11 items-center rounded-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Terms
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

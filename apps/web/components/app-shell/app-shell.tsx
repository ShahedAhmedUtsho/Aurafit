"use client";

import type { MeData } from "@aurafit/shared";
import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useMe } from "@/hooks/use-me";
import { ADMIN_NAV, isActive, isTabActive, MAIN_NAV, SECONDARY_NAV, type NavItem } from "./nav";
import { RestTimerBar } from "@/components/workout/rest-timer-bar";
import { ResumeBanner } from "@/components/workout/resume-banner";
import { UserMenu } from "./user-menu";

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

export function AppShell({ initialMe, children }: { initialMe: MeData; children: ReactNode }) {
  const pathname = usePathname();
  const { data: me = initialMe } = useMe(initialMe);
  const isAdmin = me.user.role === "ADMIN";

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>

      {/* Desktop: sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar md:flex">
        <div className="flex h-16 items-center px-5">
          <Link
            href="/home"
            className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Logo />
          </Link>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 px-3 py-2">
          {MAIN_NAV.map((item) => (
            <SidebarLink key={item.href} item={item} pathname={pathname} />
          ))}
          <div className="my-2 border-t" role="separator" />
          {SECONDARY_NAV.map((item) => (
            <SidebarLink key={item.href} item={item} pathname={pathname} />
          ))}
          {isAdmin ? (
            <>
              <div className="my-2 border-t" role="separator" />
              <SidebarLink item={ADMIN_NAV} pathname={pathname} />
            </>
          ) : null}
        </nav>
        <div className="flex items-center gap-1 border-t p-3">
          <div className="min-w-0 flex-1">
            <UserMenu me={me} expanded />
          </div>
          <ThemeToggle />
        </div>
      </aside>

      {/* Mobile: top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden">
        <Link
          href="/home"
          className="inline-flex min-h-11 items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Logo className="text-base" />
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <UserMenu me={me} />
        </div>
      </header>

      <main id="main" className="px-4 pt-6 pb-28 md:ml-64 md:px-8 md:pt-10 md:pb-12">
        <div className="mx-auto w-full max-w-5xl">
          <ResumeBanner />
          {children}
        </div>
      </main>

      <RestTimerBar />

      {/* Mobile: bottom tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/85 md:hidden"
      >
        <ul className="grid grid-cols-5">
          {MAIN_NAV.map((item) => {
            const active = isTabActive(pathname, item);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium outline-none focus-visible:bg-accent",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

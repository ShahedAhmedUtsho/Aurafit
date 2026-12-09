import {
  BookOpen,
  ChartLine,
  Dumbbell,
  History,
  House,
  ListChecks,
  Shield,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Other pages that belong to this tab on phones (they have no tab of their own). */
  includes?: string[];
}

/** The five main areas: bottom tabs on phones, the sidebar on larger screens. */
export const MAIN_NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/routines", label: "Routines", icon: ListChecks, includes: ["/exercises"] },
  { href: "/progress", label: "Progress", icon: ChartLine, includes: ["/history"] },
  { href: "/profile", label: "Profile", icon: UserRound },
];

/** Extra pages in the desktop sidebar. On phones they are linked from their parent screen. */
export const SECONDARY_NAV: NavItem[] = [
  { href: "/exercises", label: "Exercises", icon: BookOpen },
  { href: "/history", label: "History", icon: History },
];

export const ADMIN_NAV: NavItem = { href: "/admin", label: "Admin", icon: Shield };

export const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** For the phone tab bar: a tab is also active on the pages it includes. */
export const isTabActive = (pathname: string, item: NavItem) =>
  isActive(pathname, item.href) || (item.includes ?? []).some((href) => isActive(pathname, href));

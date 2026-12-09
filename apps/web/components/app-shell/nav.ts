import {
  ChartLine,
  Dumbbell,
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
}

/** The five main areas: bottom tabs on phones, the sidebar on larger screens. */
export const MAIN_NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/routines", label: "Routines", icon: ListChecks },
  { href: "/progress", label: "Progress", icon: ChartLine },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export const ADMIN_NAV: NavItem = { href: "/admin", label: "Admin", icon: Shield };

export const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

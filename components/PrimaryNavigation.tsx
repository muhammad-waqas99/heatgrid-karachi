"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Map, Flag, CalendarDays, Route, ShieldPlus } from "lucide-react";

const destinations = [
  { label: "City map", href: "/", icon: Map },
  { label: "Report", href: "/reports/new", icon: Flag },
  { label: "Cleanups", href: "/cleanups", icon: CalendarDays },
  { label: "Plan trip", href: "/trip", icon: Route },
  { label: "Safety", href: "/safety", icon: ShieldPlus },
];

export function PrimaryNavigation() {
  const pathname = usePathname();
  return (
    <nav className="primary-nav" aria-label="Primary">
      {destinations.map(({ label, href, icon: Icon }) => {
        const section = href === "/reports/new" ? "/reports" : href;
        const current =
          pathname === href ? "page" : pathname.startsWith(section + "/") ? "location" : undefined;
        return (
          <Link key={href} href={href} aria-current={current}>
            <Icon size={19} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

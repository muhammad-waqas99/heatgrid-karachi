"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Droplet,
  Map,
  Flag,
  CalendarDays,
  Route,
  ShieldPlus,
  LayoutDashboard,
  Tent,
  ClipboardList,
} from "lucide-react";
import { usePreview } from "./demo/Preview";

const destinations = [
  { label: "City map", href: "/", icon: Map },
  { label: "Plan trip", href: "/trip", icon: Route },
  { label: "Cleanups", href: "/cleanups", icon: CalendarDays },
  { label: "Report", href: "/reports/new", icon: Flag },
  { label: "Water Reminder", href: "/water-reminder", icon: Droplet },
  { label: "Safety", href: "/safety", icon: ShieldPlus },
  { label: "Showcase", href: "/showcase", icon: LayoutDashboard },
];

const portals = {
  Citizen: { label: "My activity", href: "/my-activity", icon: ClipboardList },
  Operator: { label: "My station", href: "/operator", icon: Tent },
  Admin: { label: "City operations", href: "/admin", icon: LayoutDashboard },
};

export function PrimaryNavigation() {
  const pathname = usePathname();
  const { workspace } = usePreview();
  const portal = workspace && portals[workspace];
  return (
    <nav className="primary-nav" aria-label="Primary">
      {destinations.map(({ label, href, icon: Icon }) => {
        const section = href === "/reports/new" ? "/reports" : href;
        const current =
          pathname === href ? "page" : pathname.startsWith(section + "/") ? "location" : undefined;
        return (
          <Link key={href} aria-label={label} title={label} href={href} aria-current={current}>
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        );
      })}
      {portal && (
        <Link
          className="portal-nav"
          title={portal.label}
          aria-label={portal.label}
          href={portal.href}
          aria-current={pathname === portal.href ? "page" : undefined}
        >
          <portal.icon size={19} />
          <span>{portal.label}</span>
        </Link>
      )}
    </nav>
  );
}

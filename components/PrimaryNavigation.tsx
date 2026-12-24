"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon, type NavIconName } from "./NavIcon";

interface Destination {
  label: string;
  href: string;
  section: string;
  icon: NavIconName;
}

const destinations: Destination[] = [
  { label: "City map", href: "/", section: "/", icon: "map" },
  { label: "Report", href: "/reports/new", section: "/reports", icon: "report" },
  { label: "Cleanups", href: "/cleanups", section: "/cleanups", icon: "cleanups" },
];

export function PrimaryNavigation() {
  const pathname = usePathname();

  return (
    <nav className="primary-nav" aria-label="Primary">
      {destinations.map(({ label, href, section, icon }) => {
        const isSection = section !== "/" && pathname.startsWith(section + "/");
        const current = pathname === href ? "page" : isSection ? "location" : undefined;

        return (
          <Link key={href} href={href} aria-current={current}>
            <NavIcon name={icon} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

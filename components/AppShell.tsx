import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { NavIcon } from "./NavIcon";
import { PrimaryNavigation } from "./PrimaryNavigation";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header">
        <div className="shell-width header-inner">
          <Link href="/" className="brand" aria-label="HeatGrid Karachi">
            <Image src="/brand/karachi-emblem.png" alt="" width={52} height={52} priority />
            <span>HeatGrid <span className="brand-city">Karachi</span></span>
          </Link>
          <PrimaryNavigation />
          <Link href="/login" className="profile-link"><NavIcon name="profile" />Sign in</Link>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="shell-width main-content">{children}</main>
    </>
  );
}

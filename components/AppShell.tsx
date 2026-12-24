"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Sun, UserRound } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useEntrance } from "./Motion";
import { PreviewProvider, usePreview } from "./demo/Preview";
import { PrimaryNavigation } from "./PrimaryNavigation";
import { ReminderProvider } from "./Reminder";

function Profile() {
  const { workspace } = usePreview();
  const [dark, setDark] = useState<boolean>();
  function toggle() {
    const next = !(dark ?? window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    setDark(next);
  }
  return (
    <div className="row profile">
      <button
        className="icon-button theme"
        aria-label="Switch light and dark themes"
        onClick={toggle}
      >
        <Moon />
        <Sun />
      </button>
      <Link className="btn" href="/login">
        <UserRound size={18} />
        {workspace ?? "Sign in"}
      </Link>
    </div>
  );
}

export function AppShell({ children, startedAt }: { children: ReactNode; startedAt: number }) {
  const pathname = usePathname();
  const home = pathname === "/";
  const main = useRef<HTMLElement>(null);
  useEntrance(main, pathname, ".finder, .screen-heading, .split > *, .dashboard, .entry");
  return (
    <PreviewProvider startedAt={startedAt}>
      <ReminderProvider>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <header className="site-header">
          <Link href="/" className="brand" aria-label="HeatGrid Karachi">
            <Image src="/brand/karachi-emblem.png" alt="" width={52} height={52} priority />
            <span>
              HeatGrid <span className="brand-city">Karachi</span>
            </span>
          </Link>
          <PrimaryNavigation />
          <Profile />
        </header>
        <main ref={main} id="main-content" tabIndex={-1} className={home ? "home" : "page"}>
          {!home && (
            <div className="demo-note">
              <span className="demo-tag">Demo data</span> Changes reset on refresh
            </div>
          )}
          {children}
        </main>
      </ReminderProvider>
    </PreviewProvider>
  );
}

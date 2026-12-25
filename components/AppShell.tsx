"use client";

import { NavigationTools } from "./Controls";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MapPin, Moon, Sun, UserRound } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useEntrance } from "./Motion";
import { roleHomePaths } from "@/lib/auth";
import { LiveProvider } from "./LiveProvider";
import { Caption, WorkspaceNotice } from "./DataNotice";
import { liveMode, PreviewProvider, usePreview } from "./demo/Preview";
import { PrimaryNavigation } from "./PrimaryNavigation";
import { ReminderProvider } from "./Reminder";

function Profile() {
  const { workspace, live, setWorkspace } = usePreview();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const session = live?.auth.session;
  const role = session?.status === "authenticated" ? session.profile.role : undefined;
  async function logout() {
    if (live) {
      const result = await live.auth.signOut();
      if (!result.ok) {
        setError(result.error.message);
        router.replace("/login");
        return;
      }
    } else setWorkspace(undefined);
    setOpen(false);
    router.replace("/");
  }
  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const current = document.documentElement.dataset.theme;
    const dark = current ? current === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      event.currentTarget.animate([{ transform: "scale(.88)" }, { transform: "scale(1)" }], 180);
    try {
      localStorage.setItem("heatgrid-theme", theme);
    } catch {}
  }
  return (
    <div className="row profile">
      <button className="icon-button theme" aria-label="Switch light and dark themes" onClick={toggle}>
        <Moon />
        <Sun />
      </button>
      {workspace || session?.status === "profile_missing" ? (
        <div
          ref={menu}
          className="account-control"
          onBlur={(event) => {
            if (!menu.current?.contains(event.relatedTarget)) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              trigger.current?.focus();
            }
          }}
        >
          <button
            ref={trigger}
            className="btn"
            aria-expanded={open}
            aria-controls="account-panel"
            onClick={() => setOpen(!open)}
          >
            <UserRound size={18} />
            {workspace ?? "Account"}
          </button>
          {open && (
            <div className="account-popover stack" id="account-panel">
              <Link
                className="plain"
                href={role ? roleHomePaths[role] : "/login"}
                onClick={() => setOpen(false)}
              >
                {live ? (role ? "My workspace" : "Account options") : "Switch preview"}
              </Link>
              <button className="btn outline" onClick={logout} disabled={live?.auth.isSubmitting}>
                {live ? "Log out" : "Exit preview"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <Link className="btn" href="/login">
          <UserRound size={18} />
          Sign in
        </Link>
      )}
      {error && (
        <p className="account-popover feedback error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function AppShell({ children, startedAt }: { children: ReactNode; startedAt: number }) {
  const pathname = usePathname();
  const home = pathname === "/";
  const main = useRef<HTMLElement>(null);
  useEntrance(main, pathname, ".screen-heading");
  const Provider = liveMode ? LiveProvider : PreviewProvider;
  if (pathname === "/showcase") return children;
  return (
    <Provider startedAt={startedAt}>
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
          <NavigationTools />
          <PrimaryNavigation />
          <div className="rail-footer">
            <Link className="rail-account" href="/login" aria-label="Account options">
              <UserRound size={18} />
              <span>Account options</span>
            </Link>
            <div>
              <Caption />
            </div>
          </div>
        </header>
        <div className="topbar">
          <LocationBar />
          {!liveMode && (
            <span className="demo-tag" title="Changes reset on refresh">
              Demo preview
            </span>
          )}
          <Profile />
        </div>
        <main ref={main} id="main-content" tabIndex={-1} className={home ? "home" : "page"}>
          {!home && <WorkspaceNotice />}
          {children}
        </main>
      </ReminderProvider>
    </Provider>
  );
}

function LocationBar() {
  const { clock } = usePreview();
  return (
    <div className="row city-location">
      <MapPin size={17} />
      Karachi, Pakistan
      <time dateTime={new Date(clock).toISOString()} suppressHydrationWarning>
        {new Date(clock).toLocaleTimeString("en-GB", {
          timeZone: "Asia/Karachi",
          hour: "2-digit",
          minute: "2-digit",
        })}{" "}
        PKT
      </time>
    </div>
  );
}

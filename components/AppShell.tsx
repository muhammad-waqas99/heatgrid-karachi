"use client";

import { demoEnabled, demoRole, exitDemo } from "@/lib/localDemo";
import {CivicBoundary} from "./Civic";
import { NavigationTools } from "./Controls";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MapPin, UserRound } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useEntrance } from "./Motion";
import { roleHomePaths } from "@/lib/auth";
import { LiveProvider } from "./LiveProvider";
import { Caption, WorkspaceNotice } from "./DataNotice";
import { liveMode, PreviewProvider, usePreview } from "./demo/Preview";
import { PrimaryNavigation } from "./PrimaryNavigation";
import { ReminderMenu, ReminderProvider } from "./Reminder";

import { ToastStack, notify } from "./Feedback";
import { HoldExit, Splash, OriginMenu } from "./OverviewControls";
function Profile({ home }: { home: boolean }) {
  const { workspace, live, setWorkspace } = usePreview();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const session = live?.auth.session;
  const role = session?.status === "authenticated" ? session.profile.role : undefined;
  async function logout() {
    if (!live && demoRole()) return exitDemo();
    if (live) {
      const result = await live.auth.signOut();
      if (!result.ok) {
        setError(result.error.message);
        if (!home) router.replace("/login");
        return false;
      }
    } else setWorkspace(undefined);
    setOpen(false);
    if (home) notify(live ? "Signed out" : "Preview closed", "success");
    router.replace("/");
  }
  return (
    <div className="row profile">
      <ReminderMenu />
      <Splash />
      {workspace || (!live && demoRole()) || session?.status === "profile_missing" ? (
        <div
          ref={menu}
          className="account-control"
          onBlur={(event) => {
            if (!menu.current?.querySelector("dialog[open]") && !menu.current?.contains(event.relatedTarget))
              setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !menu.current?.querySelector("dialog[open]")) {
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
            {workspace ?? (!live ? "Guest" : "Account")}
          </button>
          {open && home ? (
            <OriginMenu id="account-panel" anchor={trigger}>
              <Link
                className="plain"
                href={role ? roleHomePaths[role] : "/login"}
                onClick={() => setOpen(false)}
              >
                {live
                  ? role
                    ? "My workspace"
                    : "Account options"
                  : demoRole()
                    ? "Switch Demo Role"
                    : "Switch preview"}
              </Link>
              <HoldExit
                action={logout}
                label={live ? "Log out" : demoRole() ? "Exit Demo" : "Exit preview"}
              />
            </OriginMenu>
          ) : (
            open && (
              <div className="account-popover stack" id="account-panel">
                <Link
                  className="plain"
                  href={role ? roleHomePaths[role] : "/login"}
                  onClick={() => setOpen(false)}
                >
                  {live
                    ? role
                      ? "My workspace"
                      : "Account options"
                    : demoRole()
                      ? "Switch Demo Role"
                      : "Switch preview"}
                </Link>
                <button className="btn outline" onClick={logout} disabled={live?.auth.isSubmitting}>
                  {live ? "Log out" : demoRole() ? "Exit Demo" : "Exit preview"}
                </button>
              </div>
            )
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

const subscribe = () => () => {};
export function AppShell({ children, startedAt }: { children: ReactNode; startedAt: number }) {
  const pathname = usePathname();
  const home = pathname === "/";
  const main = useRef<HTMLElement>(null);
  useEntrance(main, pathname, ".screen-heading");
  const role = useSyncExternalStore(subscribe, demoRole, () => (demoEnabled ? undefined : null));
  if (role === undefined) return null;
  const usingLive = liveMode && !role;
  const Provider = usingLive ? LiveProvider : PreviewProvider;
  if (pathname === "/showcase") return children;
  return (
    <Provider startedAt={startedAt}>
      <ReminderProvider>
        <ToastStack />
        {pathname === "/login" ? (
          children
        ) : (
          <>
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
              {home && <div id="overview-search" />}
              <LocationBar />
              {!usingLive && (
                <span className="demo-tag" title="Changes reset on refresh">
                  Demo preview
                </span>
              )}
              <Profile home={home} />
            </div>
            <main ref={main} id="main-content" tabIndex={-1} className={home ? "home" : "page"}>
              {!home && <WorkspaceNotice />}
              <CivicBoundary>{children}</CivicBoundary>
            </main>
          </>
        )}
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

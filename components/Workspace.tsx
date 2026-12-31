"use client";

import { demoRole, localDemo, enterDemo, exitDemo, type DemoRole } from "@/lib/localDemo";
import { CustomPopover } from "./Disclosure";
import { Identity } from "./Controls";
import { useState } from "react";
import { Check, Eye, EyeOff, ArrowRight, ChevronRight, UserRound, Tent, ClipboardList } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, type ReactNode } from "react";
import { usePreview } from "./demo/Preview";
import { roleHomePaths } from "@/lib/auth";
import { DataNotice } from "./DataNotice";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef, useEffect } from "react";
import { Glide, useEntrance } from "./Motion";
import { Splash, Tap, HoldExit } from "./OverviewControls";
const Backdrop = dynamic(() => import("./KarachiBackdrop"), { ssr: false });
import { ScreenHeading } from "./ScreenHeading";

const routes = { Citizen: "/my-activity", Operator: "/operator", Admin: "/admin" };
const icons = { Citizen: UserRound, Operator: Tent, Admin: ClipboardList };
const descriptions = {
  Citizen: "Track reports and joined cleanups",
  Operator: "Confirm station status and resources",
  Admin: "Review issues and coordinate events",
};
type Workspace = keyof typeof routes;

export function Gate({ name, children }: { name: Workspace; children: ReactNode }) {
  const { workspace, setWorkspace, live } = usePreview();
  const pathname = usePathname();
  if (live) {
    const { session, error } = live.auth;
    if (session.status === "loading") return <DataNotice loading>Checking account access…</DataNotice>;
    if (workspace === name) return children;
    return (
      <>
        <ScreenHeading section="Account" title={name + " access required"} />
        <section className="panel stack gate">
          <Identity />
          <p>
            {error?.message ??
              (session.status === "guest"
                ? "Sign in with an authorized account to continue."
                : "This workspace requires a different account role.")}
          </p>
          <Link className="btn" href={"/login?next=" + encodeURIComponent(pathname)}>
            Account options
          </Link>
          {name==="Citizen" && session.status==="guest" && <Link className="text-link" href="/signup">Create citizen account</Link>}
        </section>
      </>
    );
  }
  if (workspace === name) return children;
  return (
    <>
      <ScreenHeading section="Account" title={name + " access required"} />
      <section className="panel stack gate">
        <Identity />
        <p>Open the {name.toLowerCase()} preview to explore this screen with sample data.</p>
        <div className="row wrap">
          <button
            className="btn"
            onClick={() => (demoRole() ? enterDemo(name, routes[name]) : setWorkspace(name))}
          >
            Open {name.toLowerCase()} preview
          </button>
          <Link className="plain" href="/login">
            View account options
          </Link>
        </div>
      </section>
    </>
  );
}

export function Account({ next }: { next?: string }) {
  const { live, workspace, setWorkspace } = usePreview(),
    router = useRouter();
  const [preview, setPreview] = useState(Boolean(demoRole() || (workspace && !live))),
    [reveal, setReveal] = useState(false),
    [success, setSuccess] = useState(""),
    [invalid, setInvalid] = useState("");
  const session = live?.auth.session,
    signed = session?.status === "authenticated" || session?.status === "profile_missing";
  const page = useRef<HTMLElement>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEntrance(page, "access", ".glass, .glass > *");
  useEffect(() => () => clearTimeout(timer.current), []);
  function go(path: string, message: string, replace = false) {
    const panel = page.current?.querySelector<HTMLElement>(".glass");
    if (panel) panel.style.minHeight = panel.offsetHeight + "px";
    setSuccess(message);
    timer.current = setTimeout(
      () => {
        if (replace) router.replace(path);
        else router.push(path);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420,
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!live || success) return;
    const result = await live.auth.signIn({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (!result.ok) return;
    const role = result.data.profile.role;
    const citizenTarget =
      typeof next === "string" && (next === "/reports/new" || /^\/cleanups\/[0-9a-f-]{36}$/i.test(next));
    go(role === "citizen" && citizenTarget ? next : roleHomePaths[role], "Signed in", true);
  }
  return (
    <main className="access" ref={page} data-leaving={!!success}>
      <header>
        <Link href="/" className="row">
          <Image alt="" priority src="/brand/karachi-emblem.png" width={44} height={44} />
          HeatGrid Karachi
        </Link>
        <Splash />
      </header>
      <div className="scene-host" aria-hidden>
        <Image fill priority unoptimized alt="" src="/brand/karachi-overview.webp" />
        <Backdrop />
      </div>
      <section className="glass">
        <h1>{demoRole() ? "Switch Demo Role" : signed ? "Your account" : "Welcome back"}</h1>
        <p>
          {demoRole()
            ? "Explore HeatGrid with isolated sample records."
            : signed
              ? "Manage your HeatGrid session."
              : "Find water, shade and relief across Karachi."}
        </p>
        {!live && !success && !demoRole() && (
          <Glide selected={String(preview)} className="access-tabs">
            <button aria-pressed={!preview} onClick={() => setPreview(false)}>
              Sign in
            </button>
            <button aria-pressed={preview} onClick={() => setPreview(true)}>
              Preview roles
            </button>
          </Glide>
        )}
        {success ? (
          <div className="access-success" role="status">
            <div className="row">
              <Check size={22} />
              {success}
            </div>
          </div>
        ) : session?.status === "loading" ? (
          <DataNotice loading>Checking your session…</DataNotice>
        ) : signed && live ? (
          <div className="stack">
            <Identity />
            {session.status === "authenticated" && (
              <Link className="btn" href={roleHomePaths[session.profile.role]}>
                Open workspace
              </Link>
            )}
            <HoldExit label="Log out" action={async () => (await live.auth.signOut()).ok} />
          </div>
        ) : demoRole() ? (
          <DemoOptions />
        ) : preview && !live ? (
          <div className="role-options">
            {(Object.keys(routes) as Workspace[]).map((name) => {
              const Icon = icons[name];
              return (
                <button
                  key={name}
                  aria-label={name + " preview"}
                  className="workspace-option"
                  onClick={() => {
                    setWorkspace(name);
                    go(routes[name], name + " preview");
                  }}
                >
                  <Icon />
                  <span>
                    <strong>{name} preview</strong>
                    <small>{descriptions[name]}</small>
                  </span>
                  <ChevronRight />
                </button>
              );
            })}
            <small>Sample records reset on refresh. Use fictional information only.</small>
          </div>
        ) : (
          <form
            onSubmit={submit}
            onInvalid={(e) => setInvalid((e.target as HTMLInputElement).validationMessage)}
            onInput={() => setInvalid("")}
          >
            <label>
              <input
                type="email"
                placeholder=" "
                autoComplete="username"
                name="email"
                required
                readOnly={!live}
              />
              <span>Email address</span>
            </label>
            <div className="password-line">
              <label>
                <input
                  name="password"
                  placeholder=" "
                  id="account-password"
                  type={reveal ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  readOnly={!live}
                />
                <span>Password</span>
              </label>
              <button
                type="button"
                aria-label={reveal ? "Hide password" : "Show password"}
                aria-controls="account-password"
                onClick={() => setReveal(!reveal)}
              >
                {reveal ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {invalid && <p role="alert">{invalid}</p>}
            <Tap busy={live?.auth.isSubmitting} disabled={!live}>
              {live?.auth.isSubmitting ? "Signing in…" : "Sign in"}
              <ArrowRight size={17} />
            </Tap>
            {!live && <small>Email sign-in is offline. Try a preview role or enter as a guest.</small>}
          </form>
        )}
        {live?.auth.error && <p role="alert">{live.auth.error.message}</p>}
        {!success && !signed && !demoRole() && session?.status !== "loading" && (
          <>
            <Tap
              className={live ? "outline" : "guest"}
              disabled={live?.auth.isSubmitting}
              onClick={() => {
                if (!live) setWorkspace(undefined);
                go("/", "Opening city overview");
              }}
            >
              <UserRound size={17} />
              Continue as Guest
            </Tap>
            {localDemo() && (
              <CustomPopover className="quick-access" label="Quick Demo Access">
                <DemoOptions />
              </CustomPopover>
            )}
            <small>
              New to HeatGrid?{" "}
              <Link className="text-link" href="/signup">
                Sign up
              </Link>{" "}
              · <Link href="/cleanups">View cleanups</Link>
            </small>
          </>
        )}
      </section>
    </main>
  );
}

function DemoOptions() {
  const [busy, setBusy] = useState<DemoRole>();
  const [error, setError] = useState(false);
  return (
    <div className="role-options demo-choices">
      <small>Isolated sample data · Changes reset on refresh or role switch.</small>
      {(["Guest", "Citizen", "Operator", "Admin"] as const).map((role) => {
        const Icon = role === "Guest" ? UserRound : icons[role];
        const title = {
          Guest: "Guest",
          Citizen: "Citizen / Rider",
          Operator: "Station Operator",
          Admin: "Administrator",
        }[role];
        return (
          <button
            key={role}
            disabled={!!busy}
            aria-label={title}
            aria-busy={role === busy}
            className="workspace-option"
            onClick={() => {
              setBusy(role);
              try {
                enterDemo(role, role === "Guest" ? "/" : routes[role]);
              } catch {
                setBusy(undefined);
                setError(true);
              }
            }}
          >
            <Icon />
            <span>
              <strong>{busy === role ? "Opening…" : title}</strong>
              <small>{role === "Guest" ? "Explore water stations and plan trips" : descriptions[role]}</small>
            </span>
            <ChevronRight />
          </button>
        );
      })}
      {error && <p role="alert">Enable tab storage to use demo access.</p>}
      {demoRole() && (
        <>
          <button className="plain" onClick={() => window.location.reload()}>
            Reset demo data
          </button>
          <button className="btn outline" onClick={exitDemo}>
            Exit Demo
          </button>
        </>
      )}
    </div>
  );
}

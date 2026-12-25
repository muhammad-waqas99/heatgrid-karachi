"use client";

import { Identity } from "./Controls";
import { useState } from "react";
import { LockKeyhole, ChevronRight, UserRound, Tent, ClipboardList } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, type ReactNode } from "react";
import { usePreview } from "./demo/Preview";
import { roleHomePaths } from "@/lib/auth";
import { DataNotice } from "./DataNotice";
import { UserPlus } from "lucide-react";
import { ScreenHeading } from "./ScreenHeading";

const routes = { Citizen: "/my-activity", Operator: "/operator", Admin: "/admin" };
const icons = { Citizen: UserRound, Operator: Tent, Admin: ClipboardList };
const descriptions = {
  Citizen: "Track reports and joined cleanups",
  Operator: "Confirm resources at your station",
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
          <button className="btn" onClick={() => setWorkspace(name)}>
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

function DemoAccount() {
  const { workspace, setWorkspace } = usePreview();
  const router = useRouter();
  function preview(name: Workspace) {
    setWorkspace(name);
    router.push(routes[name]);
  }
  return (
    <>
      <ScreenHeading section="Account" title={workspace ? workspace + " preview" : "Sign in"} />
      <div className="split account">
        <Identity />
        <section className="stack panel">
          <h2>Explore the demo</h2>
          <p>
            Each preview uses fictional records. Changes stay in this tab until refresh. Use sample
            information only.
          </p>
          {(Object.keys(routes) as Workspace[]).map((name) => {
            const Icon = icons[name];
            return (
              <button
                key={name}
                aria-label={name + " preview"}
                className="workspace-option"
                onClick={() => preview(name)}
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
          {workspace && (
            <button
              className="plain"
              onClick={() => {
                setWorkspace(undefined);
                router.push("/");
              }}
            >
              Exit preview
            </button>
          )}
        </section>
        <section className="stack">
          <LockKeyhole size={26} />
          <h2>Account access</h2>
          <p>
            Account sign-in is offline. You can still browse the city map, check cleanup events and read the
            safety guide.
          </p>
          <Link className="text-link" href="/signup">
            Getting a citizen account
          </Link>
          <Link className="text-link" href="/">
            Browse city map
          </Link>
          <Link className="text-link" href="/cleanups">
            View cleanups
          </Link>
        </section>
      </div>
    </>
  );
}

export function Account({ next }: { next?: string }) {
  const { live } = usePreview();
  const router = useRouter();
  const [reveal, setReveal] = useState(false);
  if (!live) return <DemoAccount />;
  const { session, error, signIn, signOut, isSubmitting } = live.auth;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await signIn({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (!result.ok) return;
    const role = result.data.profile.role;
    const citizenTarget =
      typeof next === "string" && (next === "/reports/new" || /^\/cleanups\/[0-9a-f-]{36}$/i.test(next));
    router.replace(role === "citizen" && citizenTarget ? next : roleHomePaths[role]);
  }
  return (
    <>
      <ScreenHeading
        section="Account"
        title={
          session.status === "authenticated" || session.status === "profile_missing"
            ? "Your account"
            : "Sign in"
        }
      />
      <div className="split account">
        <Identity />
        <section className="panel stack">
          {session.status === "loading" ? (
            <DataNotice loading>Checking your session…</DataNotice>
          ) : session.status === "authenticated" || session.status === "profile_missing" ? (
            <>
              {session.status === "authenticated" && (
                <>
                  <p>Signed in as {session.profile.role}.</p>
                  <Link className="btn" href={roleHomePaths[session.profile.role]}>
                    Open workspace
                  </Link>
                </>
              )}
              <button className="plain" disabled={isSubmitting} onClick={() => void signOut()}>
                Log out
              </button>
            </>
          ) : (
            <form className="stack" onSubmit={submit}>
              <label className="field">
                Email address
                <input name="email" type="email" autoComplete="username" required />
              </label>
              <label className="field">
                Password
                <input
                  id="account-password"
                  name="password"
                  type={reveal ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
              </label>
              <button
                className="plain reveal"
                type="button"
                aria-controls="account-password"
                onClick={() => setReveal(!reveal)}
              >
                {reveal ? "Hide password" : "Show password"}
              </button>
              <button className="btn" disabled={isSubmitting}>
                {isSubmitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          )}
          {error && (
            <p className="feedback error" role="alert">
              {error.message}
            </p>
          )}
        </section>
        <aside className="stack">
          <UserPlus size={26} />
          <h2>Citizen access</h2>
          <p>Use the email and password issued for your HeatGrid account.</p>
          <Link className="text-link" href="/signup">
            Getting a citizen account
          </Link>
        </aside>
      </div>
    </>
  );
}

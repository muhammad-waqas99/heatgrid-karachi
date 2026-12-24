"use client";

import { ChevronRight, UserRound, Tent, ClipboardList, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode } from "react";
import { usePreview } from "./demo/Preview";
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
  const { workspace, setWorkspace } = usePreview();
  if (workspace === name) return children;
  return (
    <>
      <ScreenHeading section="Account" title={name + " access required"} />
      <section className="panel stack gate">
        <LockKeyhole />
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

export function Account() {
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
            Account sign-in is offline. You can still browse the city map, check cleanup events and
            read the safety guide.
          </p>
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

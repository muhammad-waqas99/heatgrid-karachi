"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { UserRoundPlus } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { usePreview } from "./demo/Preview";
import { Tap } from "./OverviewControls";

export function CitizenSignup() {
  const { live, workspace } = usePreview();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [sent, confirm] = useState(false),
    [show, reveal] = useState(false);
  const lock = useRef(false);
  async function register(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const client = getSupabaseBrowserClient();
    if (!client) return setError("Registration is unavailable in preview mode.");
    const form = e.currentTarget,
      data = new FormData(form);
    const display = String(data.get("display")).trim(),
      password = String(data.get("password"));
    if (display.length < 2 || /[@<>]/.test(display))
      return setError("Choose a display name without an email or contact details.");
    if (password !== data.get("confirm")) return setError("Passwords do not match.");
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const { data: result, error } = await client.auth.signUp({
        email: String(data.get("email")).trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin + "/login",
          data: { heatgrid_signup: "citizen", display_name: display },
        },
      });
      if (error) {
        setError(
          error.status === 429
            ? "Too many attempts. Try again later."
            : error.code === "signup_disabled"
              ? "New registrations are disabled. Contact the organizer."
              : error.code === "weak_password"
                ? "Choose a stronger password."
                : "Could not create an account. Check your details or try signing in.",
        );
        return;
      }
      form.reset();
      if (result.session) window.location.replace("/my-activity");
      else confirm(true);
    } catch {
      setError("Connection interrupted. Check your inbox before trying again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="panel stack account-help">
      <h2 className="row">
        <UserRoundPlus size={20} /> Citizen / Rider
      </h2>
      {!live ? (
        <p>Exit preview to register a real account.</p>
      ) : live.auth.session.status === "loading" ? (
        <p role="status">Checking account…</p>
      ) : workspace ? (
        <p>You are signed in. Sign out before registering another account.</p>
      ) : sent ? (
        <p role="status">
          Check your inbox for the confirmation link, then sign in. If you already have an account, sign in
          directly.
        </p>
      ) : (
        <form className="stack" onSubmit={register}>
          <p>Report issues, propose cleanups and track your participation.</p>
          <label className="field">
            Display name
            <input required name="display" autoComplete="nickname" minLength={2} maxLength={60} />
            <small>Only shown publicly on event lists if you opt in.</small>
          </label>
          <label className="field">
            Email address
            <input required name="email" type="email" autoComplete="email" />
          </label>
          <label className="field">
            Password
            <input
              required
              name="password"
              type={show ? "text" : "password"}
              minLength={12}
              autoComplete="new-password"
            />
            <small>Use at least 12 characters.</small>
          </label>
          <label className="field">
            Confirm password
            <input
              required
              name="confirm"
              type={show ? "text" : "password"}
              minLength={12}
              autoComplete="new-password"
            />
          </label>
          <label className="row">
            <input type="checkbox" checked={show} onChange={(e) => reveal(e.target.checked)} />
            Show passwords
          </label>
          {error && <p role="alert">{error}</p>}
          <Tap type="submit" busy={busy}>
            Create citizen account
          </Tap>
        </form>
      )}
      <Link className="text-link" href="/login">
        Back to sign in
      </Link>
    </section>
  );
}

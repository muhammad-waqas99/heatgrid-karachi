import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthenticatedSession, SessionState, SignInRequest } from "./auth";
import type { ContractError, Result } from "./errors";
import { parseSessionProfile } from "./session-profile";
import { getSupabaseBrowserClient } from "./supabase";
import type { Uuid } from "./types";

interface SessionSnapshot {
  session: SessionState;
  error: ContractError | null;
  isSubmitting: boolean;
}

const unavailable = {
  code: "provider_unavailable",
  status: 503,
  message: "Sign-in is temporarily unavailable. Try again shortly.",
} satisfies ContractError;
const sessionChanged = {
  code: "unauthenticated",
  status: 401,
  message: "The session changed. Sign in again to continue.",
} satisfies ContractError;
const profileMissing = {
  code: "forbidden",
  status: 403,
  message: "This account does not have an active HeatGrid profile.",
} satisfies ContractError;
const operationPending = {
  code: "conflict",
  status: 409,
  message: "Wait for the current account action to finish.",
} satisfies ContractError;

const initialSnapshot: SessionSnapshot = { session: { status: "loading" }, error: null, isSubmitting: false };
let snapshot = initialSnapshot;
let activeIdentity: Uuid | null | undefined;
let identityVersion = 0;
let profileRequest: Promise<Result<AuthenticatedSession>> | null = null;
let stopWatching: (() => void) | null = null;
let suppressStoredSession = false;
const listeners = new Set<() => void>();

function publish(update: Partial<SessionSnapshot>) {
  snapshot = { ...snapshot, ...update };
  listeners.forEach((listener) => listener());
}

function setIdentity(userId: Uuid | null) {
  if (activeIdentity === userId) return;

  activeIdentity = userId;
  identityVersion += 1;
  profileRequest = null;
  publish({ session: { status: userId ? "loading" : "guest" }, error: null });
}

async function readProfile(
  client: SupabaseClient,
  userId: Uuid,
): Promise<Result<AuthenticatedSession>> {
  try {
    const result = await client.from("profiles").select("user_id, role, station_id")
      .eq("user_id", userId).maybeSingle();
    if (result.error) return { ok: false, error: unavailable };

    const profile = parseSessionProfile(result.data, userId);
    return profile
      ? { ok: true, data: { status: "authenticated", profile } }
      : { ok: false, error: profileMissing };
  } catch {
    return { ok: false, error: unavailable };
  }
}

function loadProfile(client: SupabaseClient, userId: Uuid) {
  if (profileRequest) return profileRequest;

  const version = identityVersion;
  profileRequest = readProfile(client, userId).then((result): Result<AuthenticatedSession> => {
    if (version !== identityVersion) return { ok: false, error: sessionChanged };
    profileRequest = null;

    if (result.ok) {
      publish({ session: result.data, error: null });
    } else {
      publish({
        session: { status: result.error.code === "forbidden" ? "profile_missing" : "guest" },
        error: result.error,
      });
    }

    return result;
  });

  return profileRequest;
}

function startWatching() {
  const client = getSupabaseBrowserClient();
  if (!client) {
    publish({ session: { status: "guest" } });
    return;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const { data } = client.auth.onAuthStateChange((event, session) => {
    clearTimeout(timer);
    timer = undefined;
    const userId = session?.user.id ?? null;
    if (suppressStoredSession && userId) return;

    const sameUser = activeIdentity === userId;
    setIdentity(userId);
    if (!userId || (sameUser && snapshot.session.status === "authenticated" && event === "SIGNED_IN")) return;

    const version = identityVersion;
    timer = setTimeout(() => {
      if (version === identityVersion && (snapshot.session.status !== "authenticated" || event === "TOKEN_REFRESHED")) {
        void loadProfile(client, userId);
      }
    }, 0);
  });

  stopWatching = () => {
    clearTimeout(timer);
    data.subscription.unsubscribe();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) startWatching();

  return () => {
    listeners.delete(listener);
    if (listeners.size !== 0) return;
    stopWatching?.();
    stopWatching = null;
    activeIdentity = undefined;
    identityVersion += 1;
    profileRequest = null;
    snapshot = initialSnapshot;
  };
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return initialSnapshot;
}

function showFailure(error: ContractError): { ok: false; error: ContractError } {
  publish({ error });
  return { ok: false, error };
}

function authStatusError(status: number | undefined): ContractError {
  if (status === 429) {
    return { code: "rate_limited", status: 429, message: "Too many attempts. Wait before trying again." };
  }
  if (status && status >= 400 && status < 500) {
    return { code: "unauthenticated", status: 401, message: "Check your email and password and try again." };
  }
  return unavailable;
}

async function signIn(request: SignInRequest): Promise<Result<AuthenticatedSession>> {
  if (snapshot.isSubmitting) return { ok: false, error: operationPending };
  const email = request.email.trim();
  if (!email || !request.password) {
    return showFailure({ code: "invalid_input", status: 400, message: "Enter an email address and password." });
  }

  const client = getSupabaseBrowserClient();
  if (!client) return showFailure(unavailable);

  publish({ isSubmitting: true, error: null });
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password: request.password });
    if (error || !data.user) return showFailure(authStatusError(error?.status));
    suppressStoredSession = false;
    setIdentity(data.user.id);
    return await loadProfile(client, data.user.id);
  } catch {
    return showFailure(unavailable);
  } finally {
    publish({ isSubmitting: false });
  }
}

async function signOut(): Promise<Result<null>> {
  if (snapshot.isSubmitting) return { ok: false, error: operationPending };

  const client = getSupabaseBrowserClient();
  suppressStoredSession = true;
  setIdentity(null);
  publish({ isSubmitting: true, error: null });
  try {
    if (client) {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) {
        return showFailure({
          ...unavailable,
          message: "Private views were closed. Retry sign-out to finish ending the session.",
        });
      }
    }
    return { ok: true, data: null };
  } catch {
    return showFailure({
      ...unavailable,
      message: "Private views were closed. Retry sign-out to finish ending the session.",
    });
  } finally {
    publish({ isSubmitting: false });
  }
}

async function refresh() {
  const client = getSupabaseBrowserClient();
  if (!client || snapshot.isSubmitting || suppressStoredSession) return;

  const version = identityVersion;
  try {
    const { data, error } = await client.auth.getSession();
    if (version !== identityVersion || snapshot.isSubmitting) return;
    if (error) {
      setIdentity(null);
      showFailure(unavailable);
      return;
    }

    const userId = data.session?.user.id ?? null;
    setIdentity(userId);
    if (userId) await loadProfile(client, userId);
  } catch {
    if (version === identityVersion && !snapshot.isSubmitting) {
      setIdentity(null);
      showFailure(unavailable);
    }
  }
}

export const sessionStore = {
  subscribe,
  getSnapshot,
  getServerSnapshot,
  signIn,
  signOut,
  refresh,
};

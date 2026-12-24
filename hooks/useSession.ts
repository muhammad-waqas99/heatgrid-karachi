"use client";

import { useSyncExternalStore } from "react";
import type { AuthenticatedSession, SessionState, SignInRequest } from "@/lib/auth";
import type { ContractError, Result } from "@/lib/errors";
import { sessionStore } from "@/lib/session-store";

export interface UseSessionResult {
  session: SessionState;
  error: ContractError | null;
  isSubmitting: boolean;
  signIn(request: SignInRequest): Promise<Result<AuthenticatedSession>>;
  signOut(): Promise<Result<null>>;
  refresh(): Promise<void>;
}

export type UseSession = () => UseSessionResult;

export function useSession(): UseSessionResult {
  const snapshot = useSyncExternalStore(
    sessionStore.subscribe,
    sessionStore.getSnapshot,
    sessionStore.getServerSnapshot,
  );

  return {
    ...snapshot,
    signIn: sessionStore.signIn,
    signOut: sessionStore.signOut,
    refresh: sessionStore.refresh,
  };
}

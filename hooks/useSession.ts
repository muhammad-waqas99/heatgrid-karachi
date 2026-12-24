import type { SignInRequest, SessionState, AuthenticatedSession } from "@/lib/auth";
import type { ContractError, Result } from "@/lib/errors";

export interface UseSessionResult {
  session: SessionState;
  error: ContractError | null;
  isSubmitting: boolean;
  signIn(request: SignInRequest): Promise<Result<AuthenticatedSession>>;
  signOut(): Promise<Result<null>>;
  refresh(): Promise<void>;
}

export type UseSession = () => UseSessionResult;

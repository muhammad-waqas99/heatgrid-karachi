import type { Profile } from "./types";

export const roleHomePaths = {
  citizen: "/my-activity",
  operator: "/operator",
  admin: "/admin",
} as const;

export interface SignInRequest {
  email: string;
  password: string;
}

export type AuthenticatedSession = { status: "authenticated"; profile: Profile };

export type SessionState =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "profile_missing" }
  | AuthenticatedSession;

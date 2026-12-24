export const errorStatuses = {
  invalid_input: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  no_route: 422,
  rate_limited: 429,
  provider_unavailable: 503,
} as const;

export type ErrorCode = keyof typeof errorStatuses;

export type ContractError = {
  [Code in ErrorCode]: { code: Code; status: (typeof errorStatuses)[Code]; message: string };
}[ErrorCode];

export interface ErrorResponse {
  error: { code: ErrorCode; message: string };
}

export type Result<Data> =
  | { ok: true; data: Data }
  | { ok: false; error: ContractError };

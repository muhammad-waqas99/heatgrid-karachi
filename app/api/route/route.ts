import { getRouteFromProvider, readRouteRequest } from "@/lib/server/routing";
import type { ErrorResponse } from "@/lib/errors";

export async function POST(request: Request) {
  const input = await readRouteRequest(request);
  const result = input.ok ? await getRouteFromProvider(input.data, request.signal) : input;
  const headers = { "Cache-Control": "no-store" };
  if (result.ok) return Response.json(result.data, { headers });

  const { code, message, status } = result.error;
  return Response.json({ error: { code, message } } satisfies ErrorResponse, { status, headers });
}

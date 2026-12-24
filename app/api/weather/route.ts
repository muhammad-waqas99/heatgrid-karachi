import type { ErrorResponse } from "@/lib/errors";
import { getKarachiWeather } from "@/lib/server/weather";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await getKarachiWeather();
  const headers = { "Cache-Control": "no-store" };
  if (result.ok) return Response.json(result.data, { headers });

  const { code, message, status } = result.error;
  const response = { error: { code, message } } satisfies ErrorResponse;
  return Response.json(response, { headers, status });
}

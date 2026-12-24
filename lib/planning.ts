import type { PlanningQueries } from "./queries";
import { getSupabaseBrowserClient } from "./supabase";

export const getPlanningZones: PlanningQueries["getPlanningZones"] = async () => {
  const client = getSupabaseBrowserClient();
  const error = { code: "provider_unavailable", status: 503, message: "Planning zones could not be loaded." } as const;
  if (!client) return { ok: false, error };
  try {
    const result = await client.from("zones")
      .select("id,center_lat,center_lng,pop,activity,demand,site_name,site_lat,site_lng,eligible")
      .order("id").abortSignal(AbortSignal.timeout(8000));
    if (result.error) return { ok: false, error };

    return {
      ok: true,
      data: result.data.map(({ center_lat, center_lng, site_name, site_lat, site_lng, ...zone }) => ({
        ...zone, centerLat: center_lat, centerLng: center_lng, siteName: site_name, siteLat: site_lat, siteLng: site_lng,
      })),
    };
  } catch {
    return { ok: false, error };
  }
};

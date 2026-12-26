import { createClient } from "@supabase/supabase-js";
import { isValidUuid } from "@/lib/validation";
import { sanitizeImage, limit } from "@/lib/server/image";
export const runtime = "nodejs";
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key && secret) return { url, key, storage: createClient(url, secret, options) };
}
function reply(status: number, data: object = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
const bucket = "heatgrid-evidence";
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET)
    return reply(401);
  const cfg = config();
  if (!cfg) return reply(503);
  const { data, error } = await cfg.storage.rpc("expired_evidence");
  if (error) return reply(503);
  const paths = data.map((o: { path: string }) => o.path);
  if (paths.length && (await cfg.storage.storage.from(bucket).remove(paths)).error) return reply(503);
  return reply(200, { removed: paths.length });
}
export async function POST(req: Request) {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return reply(401);
  const params = new URL(req.url).searchParams,
    id = params.get("id"),
    report_id = params.get("report"),
    event_id = params.get("event"),
    kind = "before";
  // Completion uploads must go through the active, versioned work assignment.
  if (event_id !== null) return reply(409);
  const photo = params.get("civic");
  if (!isValidUuid(id) || !isValidUuid(report_id)) return reply(400);
  const type = req.headers.get("content-type") ?? "";
  if (!["image/jpeg", "image/webp", "image/png"].includes(type)) return reply(415);
  const size = Number(req.headers.get("content-length"));
  if (!req.body || !Number.isSafeInteger(size) || size < 1 || size > limit) return reply(413);
  const cfg = config();
  if (!cfg) return reply(503);
  const client = createClient(cfg.url, cfg.key, { ...options, global: { headers: { Authorization: auth } } });
  try {
    const {
      data: { user },
    } = await client.auth.getUser(auth.slice(7));
    if (!user) return reply(401);
    const payload = { id: report_id, revision: Number(params.get("revision")), photo };
    if (photo) {
      if ((await client.rpc("civic_act", { cmd: "Photo check", payload })).error) return reply(403);
    }
    const storage_path = photo
      ? "civic/" + crypto.randomUUID() + ".jpg"
      : user.id + "/" + report_id + "/" + id + ".jpg";
    if (!photo) {
      const report = await client
        .from("waste_reports")
        .select("reporter_id,status")
        .eq("id", report_id)
        .maybeSingle();
      if (report.error) return reply(503);
      if (!report.data) return reply(403);

      const existing = await client.from("report_evidence").select("*").eq("report_id", report_id);
      if (existing.error) return reply(503);
      const retry = existing.data.find(
        (row) => row.storage_path === storage_path && row.event_id === event_id,
      );
      if (retry) return reply(200, retry);
      {
        if (
          report.data.reporter_id !== user.id ||
          !["pending", "verified", "scheduled"].includes(report.data.status)
        )
          return reply(403);
        if (existing.data.filter((row) => row.kind === "before").length >= 3) return reply(409);
      }
    }
    const reader = req.body.getReader(),
      chunks: Buffer[] = [];
    let count = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      count += value.length;
      if (count > size) {
        await reader.cancel();
        return reply(413);
      }
      chunks.push(Buffer.from(value));
    }
    if (count !== size) return reply(400);
    const body = await sanitizeImage(Buffer.concat(chunks), type).catch(() => null);
    if (!body) return reply(415);
    const uploaded = await cfg.storage.storage.from(bucket).upload(storage_path, body, {
      contentType: "image/jpeg",
      upsert: false,
      cacheControl: "0",
      ...(photo
        ? { metadata: { actor: user.id, job: report_id, kind: photo, revision: payload.revision } }
        : {}),
    });
    if (photo) {
      if (uploaded.error) return reply(503);
      const saved = await client.rpc("civic_act", {
        cmd: "Attach",
        payload: { ...payload, path: storage_path },
      });
      // Let the orphan sweeper handle ambiguous network outcomes.
      if (saved.error) return reply(saved.error.code === "42501" ? 403 : 409);
      return reply(200, { saved: true });
    }
    if (uploaded.error && Number(uploaded.error.statusCode) !== 409) return reply(503);
    let linked = false;
    try {
      const result = await client
        .rpc("attach_evidence", { id, report_id, kind, storage_path, event_id })
        .single();
      if (result.error || !result.data)
        return reply(result.error?.code === "PT409" ? 409 : result.error?.code === "42501" ? 403 : 503);
      linked = true;
      return reply(200, result.data);
    } finally {
      // RLS serializes deletion with attachment and only permits unlinked objects.
      if (!linked && !uploaded.error) await client.storage.from(bucket).remove([storage_path]);
    }
  } catch {
    return reply(503);
  }
}

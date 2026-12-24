import type { DatabaseRows } from "./database.types";
import type { ContractError } from "./errors";
import type { EvidenceQueries } from "./queries";
import type { AttachEvidenceRequest, RpcContracts } from "./rpc";
import { getSupabaseBrowserClient } from "./supabase";
import { isValidUuid } from "./validation";

const evidenceBucket = "heatgrid-evidence";
const maxImageBytes = 5 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const unavailable = {
  code: "provider_unavailable", status: 503, message: "Private evidence is temporarily unavailable.",
} satisfies ContractError;
const invalid = {
  code: "invalid_input", status: 400, message: "Choose a valid JPEG, PNG or WebP image up to 5 MB.",
} satisfies ContractError;
const forbidden = {
  code: "forbidden", status: 403, message: "This evidence is outside your account access.",
} satisfies ContractError;

function mapEvidence(row: DatabaseRows["report_evidence"]) {
  const { report_id: reportId, event_id: eventId, uploader_id: uploaderId, storage_path: storagePath, created_at: createdAt, ...evidence } = row;
  return { ...evidence, reportId, eventId, uploaderId, storagePath, createdAt };
}

export const getReportEvidence: EvidenceQueries["getReportEvidence"] = async (reportId) => {
  if (!isValidUuid(reportId)) return { ok: false, error: invalid };
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: unavailable };
  try {
    const { data, error } = await client.from("report_evidence").select("*").eq("report_id", reportId)
      .order("created_at").abortSignal(AbortSignal.timeout(8000));
    if (error) return { ok: false, error: error.code === "42501" ? forbidden : unavailable };
    return { ok: true, data: data.map(mapEvidence) };
  } catch {
    return { ok: false, error: unavailable };
  }
};

export const getEvidenceUrl: EvidenceQueries["getEvidenceUrl"] = async (id) => {
  if (!isValidUuid(id)) return { ok: false, error: invalid };
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: unavailable };
  try {
    const { data, error } = await client.from("report_evidence").select("storage_path").eq("id", id)
      .abortSignal(AbortSignal.timeout(8000)).maybeSingle();
    if (error || !data) return { ok: false, error: forbidden };
    const signed = await client.storage.from(evidenceBucket).createSignedUrl(data.storage_path, 60);
    if (signed.error) return { ok: false, error: unavailable };
    return { ok: true, data: { url: signed.data.signedUrl, expiresAt: new Date(Date.now() + 60_000).toISOString() } };
  } catch {
    return { ok: false, error: unavailable };
  }
};

async function prepareEvidence(file: File): Promise<Blob | null> {
  if (!allowedTypes.has(file.type) || file.size < 1 || file.size > maxImageBytes) return null;
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); } catch { return null; }
  try {
    const factor = Math.min(1, 1920 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * factor));
    canvas.height = Math.max(1, Math.round(image.height * factor));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(
      (blob) => resolve(blob?.type === "image/jpeg" && blob.size <= maxImageBytes ? blob : null),
      "image/jpeg", 0.86,
    ));
  } finally {
    image.close();
  }
}

type UploadInput = AttachEvidenceRequest extends infer Request
  ? Request extends AttachEvidenceRequest ? Omit<Request, "id" | "storagePath"> : never
  : never;

export async function uploadReportEvidence(input: UploadInput, file: File): ReturnType<EvidenceQueries["getReportEvidence"]> {
  if (!isValidUuid(input.reportId) || (input.kind === "after" && !isValidUuid(input.eventId))) return { ok: false, error: invalid };
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: unavailable };

  try {
    const blob = await prepareEvidence(file);
    if (!blob) return { ok: false, error: invalid };
    const { data: { session } } = await client.auth.getSession();
    if (!session) return { ok: false, error: forbidden };
    const id = crypto.randomUUID();
    const storagePath = `${session.user.id}/${input.reportId}/${id}.jpg`;
    const bucket = client.storage.from(evidenceBucket);
    const uploaded = await bucket.upload(storagePath, blob, { contentType: "image/jpeg", upsert: false });
    if (uploaded.error) return { ok: false, error: unavailable };

    const identity = { id, report_id: input.reportId, storage_path: storagePath };
    const args: RpcContracts["attach_evidence"]["Args"] = input.kind === "after"
      ? { ...identity, kind: input.kind, event_id: input.eventId }
      : { ...identity, kind: input.kind };
    const { data, error } = await client.rpc("attach_evidence", args).abortSignal(AbortSignal.timeout(8000)).single();
    if (error || !data) {
      await bucket.remove([storagePath]);
      if (error?.code === "PT409") {
        return { ok: false, error: { code: "conflict", status: 409, message: "Refresh this report. Evidence may already be attached." } };
      }
      return { ok: false, error: error?.code === "42501" ? forbidden : unavailable };
    }

    return { ok: true, data: [mapEvidence(data)] };
  } catch {
    return { ok: false, error: unavailable };
  }
}

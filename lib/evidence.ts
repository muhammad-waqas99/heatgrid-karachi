import type { DatabaseRows } from "./database.types";
import type { ContractError } from "./errors";
import type { EvidenceQueries } from "./queries";
import type { AttachEvidenceRequest } from "./rpc";
import { getSupabaseBrowserClient } from "./supabase";
import { isValidUuid } from "./validation";

const evidenceBucket = "heatgrid-evidence";
const maxImageBytes = 5 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const unavailable = {
  code: "provider_unavailable",
  status: 503,
  message: "Private evidence is temporarily unavailable.",
} satisfies ContractError;
const invalid = {
  code: "invalid_input",
  status: 400,
  message: "Choose a valid JPEG, PNG or WebP image up to 5 MB.",
} satisfies ContractError;
const forbidden = {
  code: "forbidden",
  status: 403,
  message: "This evidence is outside your account access.",
} satisfies ContractError;

function mapEvidence(row: DatabaseRows["report_evidence"]) {
  const {
    report_id: reportId,
    event_id: eventId,
    uploader_id: uploaderId,
    storage_path: storagePath,
    created_at: createdAt,
    ...evidence
  } = row;
  return { ...evidence, reportId, eventId, uploaderId, storagePath, createdAt };
}

export const getReportEvidence: EvidenceQueries["getReportEvidence"] = async (reportId) => {
  if (!isValidUuid(reportId)) return { ok: false, error: invalid };
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: unavailable };
  try {
    const { data, error } = await client
      .from("report_evidence")
      .select("*")
      .eq("report_id", reportId)
      .order("created_at")
      .abortSignal(AbortSignal.timeout(8000));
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
    const { data, error } = await client
      .from("report_evidence")
      .select("storage_path")
      .eq("id", id)
      .abortSignal(AbortSignal.timeout(8000))
      .maybeSingle();
    if (error || !data) return { ok: false, error: forbidden };
    const signed = await client.storage.from(evidenceBucket).createSignedUrl(data.storage_path, 60);
    if (signed.error) return { ok: false, error: unavailable };
    return {
      ok: true,
      data: { url: signed.data.signedUrl, expiresAt: new Date(Date.now() + 60_000).toISOString() },
    };
  } catch {
    return { ok: false, error: unavailable };
  }
};

export async function prepareEvidence(file: File): Promise<Blob | null> {
  if (!allowedTypes.has(file.type) || file.size < 1 || file.size > maxImageBytes) return null;
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    return null;
  }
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
    return await new Promise((resolve) =>
      canvas.toBlob(
        (blob) => resolve(blob?.type === "image/jpeg" && blob.size <= maxImageBytes ? blob : null),
        "image/jpeg",
        0.86,
      ),
    );
  } finally {
    image.close();
  }
}

type UploadInput = AttachEvidenceRequest extends infer Request
  ? Request extends AttachEvidenceRequest
    ? Omit<Request, "id" | "storagePath">
    : never
  : never;

export async function uploadReportEvidence(
  input: UploadInput,
  file: File,
  id = crypto.randomUUID(),
  progress?: (n: number) => void,
): ReturnType<EvidenceQueries["getReportEvidence"]> {
  if (!isValidUuid(input.reportId) || !allowedTypes.has(file.type) || !file.size || file.size > maxImageBytes)
    return { ok: false, error: invalid };
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: unavailable };
  try {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session) return { ok: false, error: forbidden };
    const params = new URLSearchParams({ report: input.reportId, id });
    if (input.kind === "after") params.set("event", input.eventId);
    const body = file.size > 4000000 ? await prepareEvidence(file) : file;
    if (!body) return { ok: false, error: invalid };
    const req = await new Promise<XMLHttpRequest>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", "/api/evidence?" + params);
      x.timeout = 60000;
      x.setRequestHeader("Authorization", "Bearer " + session.access_token);
      x.setRequestHeader("Content-Type", body.type);
      x.upload.onprogress = (e) => {
        if (e.lengthComputable) progress?.(Math.min(95, Math.round((95 * e.loaded) / e.total)));
      };
      x.responseType = "json";
      x.onload = () => resolve(x);
      x.onerror = x.ontimeout = reject;
      x.send(body);
    });
    if (req.status === 200 && req.response?.id === id) {
      progress?.(100);
      return { ok: true, data: [mapEvidence(req.response)] };
    }
    if (req.status === 409)
      return {
        ok: false,
        error: {
          code: "conflict",
          status: 409,
          message: "This attachment slot is unavailable. Check report details.",
        },
      };
    return {
      ok: false,
      error: [400, 413, 415].includes(req.status)
        ? invalid
        : [401, 403].includes(req.status)
          ? forbidden
          : unavailable,
    };
  } catch {
    return { ok: false, error: unavailable };
  }
}

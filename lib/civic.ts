import { getSupabaseBrowserClient } from "./supabase";
export type Entry = { action: string; note?: string; at: string; phase: string; by?: string };
export type Person = { id: string; name: string; present: boolean | null; state: string };
export type Job = {
  id: string;
  title: string;
  place: string;
  detail: string;
  lat: number;
  lng: number;
  phase: string;
  kind: string;
  revision: number;
  report?: string;
  event?: string;
  suggested?: string;
  staff?: string;
  reporter?: string;
  original?: string;
  organizer?: string;
  instructions?: string;
  round: number;
  history: Entry[];
  people?: Person[];
  files?: { path: string; kind: string; round: number }[];
};
export type EventInfo = {
  id: string;
  organizer: string;
  instructions?: string;
  names?: string[];
  cover?: string;
  phase: string;
  present: boolean | null;
  history?: Entry[];
};
export type DirectoryReport = {
  id: string | null;
  title: string;
  day: string;
  severity: string;
  phase: string;
  area: string | null;
  lat: number | null;
  lng: number | null;
  demo: boolean;
};
export type Snapshot = {
  directory?: DirectoryReport[];
  links?: { proposal: string; report: string; event: string | null }[];
  alias?: string;
  consent?: boolean;
  operators?: Person[];
  jobs?: Job[];
  events?: EventInfo[];
  notifications?: { title: string; message: string; at: string; phase: string }[];
};
export async function civicAction(cmd: string, payload: Record<string, unknown>) {
  const client = getSupabaseBrowserClient();
  if (!client) throw Error("A connected account is required.");
  const { data, error } = await client.rpc("civic_act", { cmd, payload });
  if (error)
    throw Error(
      ["PT400", "PT409"].includes(error.code)
        ? error.message
        : error.code === "42501"
          ? "This action isn’t available for your role or the current stage."
          : "Unable to save. Check the required fields and refresh.",
    );
  return data;
}
export async function sendPhoto(job: Pick<Job, "id" | "revision">, photo: string, file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5242880 || !file.size)
    throw Error("Choose a JPG, PNG or WebP up to 5 MB.");
  const token = (await getSupabaseBrowserClient()?.auth.getSession())?.data.session?.access_token;
  if (!token) throw Error("Sign in again to upload.");
  const params = new URLSearchParams({
    id: crypto.randomUUID(),
    report: job.id,
    revision: String(job.revision),
    civic: photo,
  });
  const r = await fetch("/api/evidence?" + params, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": file.type },
    body: file,
  });
  if (!r.ok)
    throw Error(
      r.status === 503
        ? "Private storage unavailable. Retry later."
        : "Photo not saved. Check the file, stage and permissions.",
    );
}

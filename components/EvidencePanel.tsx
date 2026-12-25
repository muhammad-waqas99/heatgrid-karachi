"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { EvidenceQueries } from "@/lib/queries";
import { getEvidenceUrl, getReportEvidence, uploadReportEvidence } from "@/lib/evidence";
import { DataNotice } from "./DataNotice";
import { useMutation } from "./useMutation";

type Evidence = Extract<
  Awaited<ReturnType<EvidenceQueries["getReportEvidence"]>>,
  { ok: true }
>["data"][number];

export function EvidencePanel({
  reportId,
  canUploadBefore,
  completedEventId,
}: {
  reportId: string;
  canUploadBefore: boolean;
  completedEventId?: string;
}) {
  const [photos, setPhotos] = useState<Evidence[]>();
  const [error, setError] = useState("");
  const [link, setLink] = useState<{ id: string; url: string }>();
  const [preview, setPreview] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const upload = useMutation();
  const open = useMutation();

  const refresh = useCallback(async () => {
    const result = await getReportEvidence(reportId);
    if (result.ok) {
      setPhotos([...result.data]);
      setError("");
    } else setError(result.error.message);
  }, [reportId]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => setLink(undefined), 59_000);
    return () => clearTimeout(timer);
  }, [link]);

  const before = canUploadBefore && photos?.every(({ kind }) => kind !== "before");
  const after =
    completedEventId &&
    photos?.every(({ kind, eventId }) => kind !== "after" || eventId !== completedEventId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("photo");
    if (!(file instanceof File)) return;
    const input =
      after && completedEventId
        ? { reportId, kind: "after" as const, eventId: completedEventId }
        : { reportId, kind: "before" as const };
    if (await upload.run(() => uploadReportEvidence(input, file), refresh, "Private photo attached.")) {
      form.reset();
      setPreview("");
    }
  }

  async function view(id: string) {
    setLink(undefined);
    await open.run(
      async () => {
        const result = await getEvidenceUrl(id);
        if (result.ok) setLink({ id, url: result.data.url });
        return result;
      },
      async () => {},
      "Private link ready.",
    );
  }

  return (
    <section className="entry stack">
      <h3>Private photo evidence</h3>
      {!photos && !error && <DataNotice loading>Loading evidence…</DataNotice>}
      {error && (
        <DataNotice error retry={() => void refresh()}>
          {error}
        </DataNotice>
      )}
      {photos?.length === 0 && <p>No photos attached.</p>}
      {photos?.map((photo) => (
        <div key={photo.id} className="row wrap">
          <button className="plain" disabled={open.pending} onClick={() => void view(photo.id)}>
            Generate {photo.kind} photo link
          </button>
          {link?.id === photo.id && (
            <a className="text-link" href={link.url} target="_blank" rel="noreferrer">
              Open private photo
            </a>
          )}
        </div>
      ))}
      {open.message?.error && <DataNotice error>{open.message.text}</DataNotice>}
      {(before || after) && (
        <form className="stack" onSubmit={submit}>
          <label className="field">
            {after ? "After-cleanup photo" : "Site photo"}
            <input
              type="file"
              onChange={(e) => {
                const photo = e.currentTarget.files?.[0];
                setPreview(
                  photo &&
                    photo.size <= 5 * 1024 * 1024 &&
                    ["image/jpeg", "image/png", "image/webp"].includes(photo.type)
                    ? URL.createObjectURL(photo)
                    : "",
                );
              }}
              name="photo"
              accept="image/jpeg,image/png,image/webp"
              required
            />
            <small>JPEG, PNG or WebP up to 5 MB. Avoid faces and identifying details.</small>
          </label>
          {preview && (
            <Image
              src={preview}
              unoptimized
              width={320}
              height={200}
              className="photo-preview"
              alt="Selected evidence before upload"
            />
          )}
          <button className="btn outline" disabled={upload.pending}>
            Attach private photo
          </button>
        </form>
      )}
      {upload.message && <DataNotice error={upload.message.error}>{upload.message.text}</DataNotice>}
    </section>
  );
}

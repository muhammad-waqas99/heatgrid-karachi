"use client";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import Image from "next/image";
import { Camera, ImagePlus, X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RefreshCw } from "lucide-react";
import { useRef, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { getReportEvidence, getEvidenceUrl, prepareEvidence } from "@/lib/evidence";
import { usePreview } from "./demo/Preview";
import { notify } from "./Feedback";
export type Photo = {
  id: ReturnType<typeof crypto.randomUUID>;
  file: File;
  blob: Blob;
  progress: number;
  error?: string;
};
type Item = { path?: string; id: string; kind: string; blob?: Blob };
function ObjectPhoto({ blob, label }: { blob: Blob; label: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    const frame = requestAnimationFrame(() => set(url));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return src ? <Image unoptimized width={800} height={600} src={src} alt={label} /> : null;
}
export function PhotoPicker({
  photos,
  set,
  locked,
  preview,
  checking,
  onCheck,
}: {
  photos: Photo[];
  set: Dispatch<SetStateAction<Photo[]>>;
  locked: boolean;
  preview: boolean;
  checking: boolean;
  onCheck: (v: boolean) => void;
}) {
  const library = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null),
    replace = useRef<string | undefined>(undefined);
  const [drag, setDrag] = useState(false),
    [error, show] = useState("");
  async function read(files: FileList | null, id?: string) {
    if (!files?.length || locked || checking) return;
    if (files.length + (id ? 0 : photos.length) > (id ? 1 : 3))
      return show(id ? "Replace with one image." : "Choose up to three photos.");
    onCheck(true);
    show("");
    try {
      const next: Photo[] = [];
      for (const file of Array.from(files)) {
        const blob = await prepareEvidence(file);
        if (!blob) throw Error();
        next.push({ file, blob, id: crypto.randomUUID(), progress: 0 });
      }
      set((old) => (id ? old.map((p) => (p.id === id ? next[0] : p)) : [...old, ...next]));
    } catch {
      show("Choose a readable JPG, PNG or WebP up to 5 MB each.");
    } finally {
      onCheck(false);
    }
  }
  const blocked = locked || checking;
  return (
    <section
      className="photo-picker"
      data-drag={drag}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void read(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        ref={library}
        onChange={(e) => {
          void read(e.target.files, replace.current);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        ref={camera}
        onChange={(e) => {
          void read(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="row between wrap">
        <strong>Photo evidence · Optional</strong>
        <small>{photos.length} / 3</small>
      </div>
      <small>
        Drop JPG, PNG or WebP · 5 MB each. Avoid faces and personal details.{" "}
        {preview ? "Demo only. Photos stay in memory until refresh." : "Private to you and administrators."}
      </small>
      <div className="row wrap">
        {photos.map((p, i) => (
          <div className="photo-slot" key={p.id}>
            <ObjectPhoto blob={p.blob} label={"Selected photo " + (i + 1)} />
            {p.progress < 100 && (
              <>
                <button
                  type="button"
                  disabled={blocked}
                  aria-label={"Remove photo " + (i + 1)}
                  onClick={() => {
                    set((old) => old.filter((x) => x !== p));
                    show("");
                  }}
                >
                  <X size={16} />
                </button>
                <button
                  type="button"
                  disabled={blocked}
                  aria-label={"Replace photo " + (i + 1)}
                  onClick={() => {
                    replace.current = p.id;
                    library.current?.click();
                  }}
                >
                  <RefreshCw size={15} />
                </button>
              </>
            )}
            {p.progress === 100 ? (
              <small>✓ Uploaded</small>
            ) : (
              p.progress > 0 && <progress aria-label="Photo upload" value={p.progress} max={100} />
            )}
          </div>
        ))}
        {photos.length < 3 && (
          <>
            <button
              type="button"
              className="plain"
              disabled={blocked}
              onClick={() => {
                replace.current = undefined;
                library.current?.click();
              }}
            >
              <ImagePlus size={17} />
              {checking ? "Checking…" : "Browse"}
            </button>
            <button
              type="button"
              className="plain"
              disabled={blocked}
              onClick={() => camera.current?.click()}
            >
              <Camera size={17} />
              Camera
            </button>
          </>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      {photos.map(
        (p, i) =>
          p.error && (
            <p role="alert" key={p.id}>
              Photo {i + 1} · {p.error}
            </p>
          ),
      )}
    </section>
  );
}
export function ReportPhotos({ reportId, preview }: { reportId: string; preview: boolean }) {
  const { issues } = usePreview();
  const [items, set] = useState<Item[]>([]),
    [failed, fail] = useState(false),
    [retry, again] = useState(0);
  useEffect(() => {
    if (preview) return;
    let active = true;
    getReportEvidence(reportId).then((r) => {
      if (active) {
        fail(!r.ok);
        if (r.ok) set([...r.data]);
      }
    });
    return () => {
      active = false;
    };
  }, [preview, reportId, retry]);
  if (failed)
    return (
      <button className="plain" onClick={() => again((n) => n + 1)}>
        Retry private photos
      </button>
    );
  const demo = preview ? (issues.find((i) => i.id === reportId)?.previewPhotos ?? []) : [];
  return <Gallery items={preview ? demo.map((blob, i) => ({ id: String(i), kind: "Demo", blob })) : items} />;
}
export function Gallery({ items }: { items: Item[] }) {
  const [photos, set] = useState<Record<string, Blob>>({}),
    [failed, fail] = useState(false),
    [retry, again] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    [index, select] = useState(0),
    [zoom, scale] = useState(1);
  useEffect(() => {
    let live = true;
    async function load() {
      for (const item of items) {
        if (!live) return;
        if (item.blob) continue;
        try {
          let url: string;
          if (item.path) {
            const result = await getSupabaseBrowserClient()
              ?.storage.from("heatgrid-evidence")
              .createSignedUrl(item.path, 60);
            if (!result?.data) throw Error();
            url = result.data.signedUrl;
          } else {
            const result = await getEvidenceUrl(item.id);
            if (!result.ok) throw Error();
            url = result.data.url;
          }
          const res = await fetch(url, { cache: "no-store", referrerPolicy: "no-referrer" });
          if (!res.ok) throw Error();
          const blob = await res.blob();
          if (live) set((old) => ({ ...old, [item.id]: blob }));
        } catch {
          if (live) fail(true);
        }
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [items, retry]);
  if (!items.length) return null;
  const current = items[index],
    full = current?.blob ?? photos[current?.id];
  function move(n: number) {
    scale(1);
    select((n + items.length) % items.length);
  }
  return (
    <div className="gallery row wrap">
      {items.map((p, i) => {
        const blob = p.blob ?? photos[p.id];
        return (
          <button
            type="button"
            className="photo-thumb"
            key={p.id}
            disabled={!blob}
            aria-label={"View " + p.kind + " photo " + (i + 1)}
            onClick={() => {
              move(i);
              dialog.current?.showModal();
            }}
          >
            {blob ? <ObjectPhoto blob={blob} label={p.kind + " photo"} /> : "…"}
          </button>
        );
      })}
      {failed && (
        <button
          className="plain"
          onClick={() => {
            fail(false);
            again((n) => n + 1);
            notify("Refreshing private photos");
          }}
        >
          Retry photos
        </button>
      )}
      <dialog
        className="lightbox"
        aria-label="Report photos"
        ref={dialog}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(index - 1);
          if (e.key === "ArrowRight") move(index + 1);
        }}
      >
        <div className="row between wrap">
          <strong>
            {current?.kind} · {index + 1} / {items.length}
          </strong>
          <div className="row">
            <button aria-label="Zoom out" disabled={zoom === 1} onClick={() => scale(zoom - 1)}>
              <ZoomOut />
            </button>
            <button aria-label="Zoom in" disabled={zoom >= 4} onClick={() => scale(zoom + 1)}>
              <ZoomIn />
            </button>
            <button aria-label="Close photos" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
        </div>
        <div className="photo-scroll">
          <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
            {full && <ObjectPhoto key={current.id} blob={full} label="Report evidence" />}
          </div>
        </div>
        {items.length > 1 && (
          <div className="row between">
            <button aria-label="Previous photo" onClick={() => move(index - 1)}>
              <ChevronLeft />
            </button>
            <button aria-label="Next photo" onClick={() => move(index + 1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}

"use client";
import { Search, X, PanelLeftClose, PanelLeftOpen, Compass } from "lucide-react";
import { useRef, useState } from "react";
import { usePreview } from "./demo/Preview";
export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  function reset() {
    onChange("");
    field.current?.focus();
  }
  return (
    <div className="lookup">
      <Search size={17} />
      <input
        ref={field}
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            reset();
          }
        }}
      />
      {value && (
        <button type="button" aria-label={"Clear " + label} onClick={reset}>
          <X size={17} />
        </button>
      )}
    </div>
  );
}
export function NavigationTools() {
  const [compact, setCompact] = useState(false);
  const { workspace } = usePreview();
  const Icon = compact ? PanelLeftOpen : PanelLeftClose;
  const label = compact ? "Expand navigation" : "Collapse navigation";
  return (
    <div className="rail-tools" data-compact={compact}>
      <strong>{workspace || "Public access"}</strong>
      <button aria-expanded={!compact} aria-label={label} title={label} onClick={() => setCompact(!compact)}>
        <Icon size={18} />
      </button>
    </div>
  );
}
export function Identity() {
  return (
    <div className="identity">
      <Compass size={24} />
      HeatGrid Karachi
    </div>
  );
}

export function ConfirmAction({
  label,
  name,
  busy,
  accept,
}: {
  label: string;
  name: string;
  busy: boolean;
  accept: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="btn outline"
        type="button"
        disabled={busy}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog ref={dialog} aria-label={label}>
        <h2>{label}?</h2>
        <p>{name}</p>
        <div className="row wrap">
          <button type="button" className="btn outline" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              void accept();
            }}
          >
            Confirm
          </button>
        </div>
      </dialog>
    </>
  );
}

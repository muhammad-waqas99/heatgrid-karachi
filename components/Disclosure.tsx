"use client";
import { ChevronDown, X } from "lucide-react";
import { useRef, useState, useId, type ReactNode } from "react";
type Props = {
  label: string;
  children: ReactNode;
  className?: string;
  onChange?: (open: boolean) => void;
  title?: string;
};
export function CustomPopover({ label, children, className = "", onChange, title = label }: Props) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId(),
    [open, set] = useState(false);
  function toggle(value: boolean) {
    set(value);
    onChange?.(value);
  }
  return (
    <div className={"disclosure " + className}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={(e) => {
          const d = ref.current!,
            r = e.currentTarget.getBoundingClientRect();
          d.showModal();
          toggle(true);
          const box = d.getBoundingClientRect();
          d.style.transformOrigin =
            Math.max(0, Math.min(box.width, r.left - box.left)) +
            "px " +
            (r.top > innerHeight / 2 ? "bottom" : "top");
        }}
      >
        {label}
        <ChevronDown size={16} />
      </button>
      <dialog
        className="hg-pop"
        ref={ref}
        id={id}
        aria-label={title}
        onClose={(e) => { if (e.currentTarget === e.target) toggle(false); }}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="stack">
          <div className="row between">
            <h2>{title}</h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Close panel"
              onClick={() => ref.current?.close()}
            >
              <X size={19} />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </div>
  );
}
export const AnimatedDisclosure = CustomPopover;
export function DataTableDrawer({ children, title }: { children: ReactNode; title: string }) {
  return (
    <CustomPopover className="chart-values" label="Data table" title={title}>
      {children}
    </CustomPopover>
  );
}

"use client";
import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type ReactNode,
  type ButtonHTMLAttributes,
  type RefObject,
} from "react";
import {
  ChevronDown,
  Check,
  RotateCcw,
  Sun,
  Moon,
  LogOut,
  LoaderCircle,
  Search,
  X,
  MapPin,
} from "lucide-react";
import { gsap } from "gsap";
import type { MapItem } from "./MapLoader";

const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
export function Splash() {
  const busy = useRef(false);
  return (
    <button
      type="button"
      className="splash"
      aria-label="Switch light and dark themes"
      onClick={(e) => {
        if (busy.current) return;
        const root = document.documentElement,
          box = e.currentTarget.getBoundingClientRect();
        const theme =
          (root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) ===
          "dark"
            ? "light"
            : "dark";
        function change() {
          root.dataset.theme = theme;
          try {
            localStorage.setItem("heatgrid-theme", theme);
          } catch {}
        }
        if (!motion() || !document.startViewTransition) return change();
        busy.current = true;
        const x = box.left + box.width / 2,
          y = box.top + box.height / 2;
        const transition = document.startViewTransition(change);
        transition.ready
          .then(() =>
            root.animate(
              {
                clipPath: [
                  "circle(0px at " + x + "px " + y + "px)",
                  "circle(" +
                    Math.ceil(Math.hypot(innerWidth, innerHeight)) +
                    "px at " +
                    x +
                    "px " +
                    y +
                    "px)",
                ],
              },
              { duration: 410, easing: "ease-out", pseudoElement: "::view-transition-new(root)" },
            ),
          )
          .catch(() => {});
        transition.finished.finally(() => {
          busy.current = false;
        });
      }}
    >
      <span>
        <Sun size={15} />
        <Moon size={15} />
      </span>
    </button>
  );
}
export function Tap({
  children,
  busy,
  done,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; done?: boolean }) {
  return (
    <button
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || !motion() || !className.includes("guest")) return;
        const b = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.translate =
          ((e.clientX - b.left) / b.width - 0.5) * 6 +
          "px " +
          ((e.clientY - b.top) / b.height - 0.5) * 4 +
          "px";
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.translate = "";
      }}
      {...rest}
      disabled={rest.disabled || busy || done}
      aria-busy={busy}
      className={"btn touch " + className}
    >
      {busy ? <LoaderCircle className="turn" size={17} /> : done ? <Check size={19} /> : null}
      {children}
    </button>
  );
}
export function HoldExit({
  action,
  label,
  reset = false,
  decision = false,
}: {
  reset?: boolean;
  decision?: boolean;
  action: () => Promise<void | boolean>;
  label: string;
}) {
  const [holding, setHolding] = useState(false),
    [done, setDone] = useState(false),
    [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    lock = useRef(false),
    dialog = useRef<HTMLDialogElement>(null);
  function cancel() {
    clearTimeout(timer.current);
    setHolding(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") cancel();
    }
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);
  async function confirm() {
    cancel();
    if (lock.current) return;
    lock.current = true;
    dialog.current?.close();
    setBusy(true);
    try {
      if ((await action()) !== false) setDone(true);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <div className="exit-box">
      <Tap
        type="button"
        className="outline"
        disabled={busy || done}
        onClick={() => dialog.current?.showModal()}
      >
        {decision ? <Check size={16} /> : reset ? <RotateCcw size={16} /> : <LogOut size={16} />}
        {label}
      </Tap>
      <Tap
        type="button"
        className="hold-action"
        busy={busy}
        done={done}
        data-active={holding}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          cancel();
          e.currentTarget.focus();
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
          setHolding(true);
          timer.current = setTimeout(confirm, 900);
        }}
        onBlur={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onPointerUp={cancel}
        onClick={(e) => {
          if (!e.detail) dialog.current?.showModal();
        }}
      >
        {done ? (decision ? "Confirmed" : reset ? "Reset" : "Signed out") : "Hold to confirm"}
      </Tap>
      <dialog ref={dialog} aria-label={label}>
        <h2>{label}?</h2>
        <div className="row wrap">
          <button className="btn outline" type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button className="btn" type="button" onClick={confirm}>
            Confirm
          </button>
        </div>
      </dialog>
    </div>
  );
}
export function OriginMenu({
  visible = true,
  anchor,
  children,
  id,
}: {
  visible?: boolean;
  anchor: RefObject<HTMLElement | null>;
  children: ReactNode;
  id: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = panel.current!,
      trigger = anchor.current!;
    if (!visible) {
      if (box.hidePopover && box.matches(":popover-open")) box.hidePopover();
      return;
    }
    if (box.showPopover) {
      if (!box.matches(":popover-open")) box.showPopover();
    } else box.removeAttribute("popover");
    function place() {
      const r = trigger.getBoundingClientRect(),
        v = window.visualViewport,
        top = v?.offsetTop ?? 0,
        left = v?.offsetLeft ?? 0,
        right = left + (v?.width ?? innerWidth),
        bottom = top + (v?.height ?? innerHeight),
        flip = id !== "place-suggestions" && r.top - top > bottom - r.bottom;
      if (id === "place-suggestions") box.style.width = r.width + "px";
      if (box.querySelector(".select-options"))
        box.style.width = Math.min(right - left - 16, Math.max(230, r.width)) + "px";
      box.style.maxHeight = Math.max(48, (flip ? r.top - top : bottom - r.bottom) - 18) + "px";
      const x = Math.max(left + 8, Math.min(r.right - box.offsetWidth, right - box.offsetWidth - 8));
      box.style.left = x + "px";
      box.style.top =
        Math.max(
          top + 6,
          Math.min(bottom - box.offsetHeight - 6, flip ? r.top - box.offsetHeight - 6 : r.bottom + 6),
        ) + "px";
      box.style.transformOrigin =
        Math.max(0, Math.min(box.offsetWidth, r.left + r.width / 2 - x)) + "px " + (flip ? "bottom" : "top");
    }
    place();
    const ob = new ResizeObserver(place);
    ob.observe(box);
    ob.observe(trigger);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      ob.disconnect();
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, id, visible]);
  return (
    <div popover="manual" className="origin-panel" data-visible={visible} ref={panel} id={id}>
      {children}
    </div>
  );
}
export function RevealSearch({
  value,
  change,
  results,
  select,
}: {
  value: string;
  change: (v: string) => void;
  results: MapItem[];
  select: (id: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [suggest, setSuggest] = useState(false);
  const field = useRef<HTMLInputElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    wrap = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open]);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!open) return;
    const el = wrap.current!;
    const timer = setTimeout(() => setExpanded(true), motion() ? 270 : 0);
    function outside(e: Event) {
      if (!el.contains(e.target as Node)) {
        setExpanded(false);
        setOpen(false);
        setSuggest(false);
      }
    }
    document.addEventListener("pointerdown", outside, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [open]);
  function close() {
    setExpanded(false);
    setOpen(false);
    setSuggest(false);
    trigger.current?.focus();
  }
  return (
    <div
      className="reveal-search"
      ref={wrap}
      data-open={open}
      onTransitionEnd={(e) => {
        if (open && e.target === e.currentTarget && e.propertyName === "width") setExpanded(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setExpanded(false);
          setSuggest(false);
          setOpen(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          e.preventDefault();
          change("");
          close();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const options = Array.from(
            wrap.current!.querySelectorAll<HTMLButtonElement>(".origin-panel[data-visible=true] button"),
          );
          if (!options.length) return;
          e.preventDefault();
          const i = options.indexOf(document.activeElement as HTMLButtonElement);
          options[
            e.key === "ArrowDown" ? (i + 1) % options.length : i <= 0 ? options.length - 1 : i - 1
          ].focus();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label="Search stations"
        aria-controls="place-suggestions"
        aria-expanded={open}
        onClick={() => {
          if (open) close();
          else {
            setOpen(true);
          }
        }}
      >
        <Search size={18} />
        <span>Search places</span>
      </button>
      <input
        type="search"
        ref={field}
        value={value}
        aria-label="Search places and areas"
        placeholder="Station or area"
        onFocus={() => {
          setOpen(true);
          setSuggest(true);
        }}
        onChange={(e) => {
          change(e.target.value);
          setSuggest(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results.length) {
            setSuggest(false);
            select(results[0].id);
          }
        }}
      />
      {value && open && (
        <button
          aria-label="Clear search"
          onClick={() => {
            change("");
            field.current?.focus();
          }}
        >
          <X size={16} />
        </button>
      )}
      <OriginMenu visible={open && expanded && suggest} anchor={wrap} id="place-suggestions">
        <small role="status">{results.length} matching places</small>
        {results.slice(0, 5).map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setSuggest(false);
              select(item.id);
            }}
          >
            <MapPin size={15} />
            <span>
              {item.name}
              <small>{item.area}</small>
            </span>
          </button>
        ))}
      </OriginMenu>
    </div>
  );
}
export function Tally({ value }: { value: number }) {
  const el = useRef<HTMLSpanElement>(null),
    last = useRef(0);
  useLayoutEffect(() => {
    const node = el.current!,
      count = { n: last.current };
    last.current = value;
    if (!motion()) {
      node.textContent = String(value);
      return;
    }
    const tween = gsap.to(count, {
      n: value,
      duration: 0.46,
      ease: "power2.out",
      onUpdate: () => {
        node.textContent = String(Math.round(count.n));
      },
    });
    return () => {
      tween.kill();
    };
  }, [value]);
  return (
    <>
      <span aria-hidden ref={el}>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}
export function Handoff({
  loading,
  children,
  kind,
}: {
  loading: boolean;
  children: ReactNode;
  kind: string;
}) {
  return loading ? (
    <div role="status" className={"placeholder " + kind}>
      <span className="sr-only">Loading {kind}</span>
      <i />
      <i />
      <i />
    </div>
  ) : (
    <>{children}</>
  );
}

export function Choice({
  id,
  label,
  options,
  value,
  update,
}: {
  id: string;
  label: string;
  options: string[];
  value: string;
  update: (v: string) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  function close() {
    setOpen(false);
    ref.current?.focus({ preventScroll: true });
  }
  return (
    <div
      className="sort-row choice"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close();
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          setOpen(true);
          const group = e.currentTarget;
          requestAnimationFrame(() => {
            const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>(".origin-panel button"));
            if (!buttons.length) return;
            const i = buttons.findIndex((b) => b === document.activeElement);
            buttons[
              e.key === "ArrowDown" ? (i + 1) % buttons.length : i <= 0 ? buttons.length - 1 : i - 1
            ].focus();
          });
        }
      }}
    >
      {label}
      <button
        ref={ref}
        aria-expanded={open}
        aria-label={label + " " + value}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {value}
        <ChevronDown size={15} />
      </button>
      {open && (
        <OriginMenu anchor={ref} id={id}>
          {options.map((v) => (
            <button
              key={v}
              aria-pressed={v === value}
              onClick={() => {
                update(v);
                close();
              }}
            >
              {v}
              {v === value && <Check size={16} />}
            </button>
          ))}
        </OriginMenu>
      )}
    </div>
  );
}

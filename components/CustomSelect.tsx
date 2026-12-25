"use client";
import {
  Children,
  isValidElement,
  useRef,
  useState,
  useId,
  useEffect,
  type ReactNode,
  type ComponentProps,
} from "react";
import { ChevronDown, Check, MapPin, Search } from "lucide-react";
import { OriginMenu } from "./OverviewControls";
type Option = { value: string; label: string; area?: string; disabled?: boolean };
type Props = {
  options: Option[];
  value: string;
  choose: (value: string) => void;
  label?: string;
  disabled?: boolean;
  searchable?: boolean;
  children?: ReactNode;
  invalid?: boolean;
  required?: boolean;
  onOpen?: () => void;
  errorId?: string;
};
export function SearchableCombobox({
  options,
  value,
  choose,
  label,
  disabled,
  searchable = true,
  children,
  invalid,
  required,
  onOpen,
  errorId,
}: Props) {
  const [query, setQuery] = useState(""),
    [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null),
    root = useRef<HTMLSpanElement>(null),
    id = useId();
  const selected = options.find((o) => o.value === value),
    list = options.filter((o) =>
      (o.label + " " + (o.area ?? "")).toLowerCase().includes(query.trim().toLowerCase()),
    );
  function close(focus = false) {
    setOpen(false);
    setQuery("");
    if (focus) trigger.current?.focus({ preventScroll: true });
  }
  function show() {
    if (disabled) return;
    onOpen?.();
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node)) close();
    }
    document.addEventListener("pointerdown", dismiss, true);
    const node = root.current;
    const field = node?.querySelector<HTMLElement>(
      "input, [aria-selected=true]:not(:disabled), [role=option]:not(:disabled)",
    );
    (node?.querySelector<HTMLElement>("[aria-selected=true]:not(:disabled)") && !searchable
      ? node.querySelector<HTMLElement>("[aria-selected=true]")
      : field
    )?.focus();
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [open, searchable]);
  function pick(o: Option) {
    if (o.disabled) return;
    choose(o.value);
    close(true);
  }
  return (
    <span
      className="hg-choice"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          e.preventDefault();
          close(true);
          return;
        }
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          const o = list.find((o) => !o.disabled && o.value);
          if (o) pick(o);
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        if (e.target instanceof HTMLInputElement && ["Home", "End"].includes(e.key)) return;
        e.preventDefault();
        if (!open) return show();
        const els = Array.from(
            root.current!.querySelectorAll<HTMLButtonElement>("[role=option]:not(:disabled)"),
          ),
          i = els.indexOf(document.activeElement as HTMLButtonElement);
        els[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? els.length - 1
              : e.key === "ArrowDown"
                ? (i + 1) % els.length
                : i <= 0
                  ? els.length - 1
                  : i - 1
        ]?.focus();
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="select-trigger"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="listbox"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        data-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onClick={() => (open ? close() : show())}
      >
        <span>{children ?? selected?.label ?? "Select"}</span>
        {required && <span className="sr-only">required</span>}
        <ChevronDown size={16} />
      </button>
      {open && (
        <OriginMenu anchor={trigger} id={id + "-popup"}>
          <div className="select-options">
            {searchable && (
              <div className="select-query">
                <Search size={16} />
                <input
                  type="search"
                  aria-label={"Search " + (label || "options")}
                  placeholder="Search by name or area"
                  autoComplete="off"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            )}
            <div role="listbox" id={id} aria-label={label || "Options"}>
              {list.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  disabled={o.disabled}
                  aria-selected={value === o.value}
                  onClick={() => pick(o)}
                >
                  {o.area && <MapPin size={17} />}
                  <span>
                    {o.label}
                    {o.area && <small>{o.area}</small>}
                  </span>
                  {value === o.value && <Check size={16} />}
                </button>
              ))}
            </div>
            {!list.length && <small role="status">No matching options</small>}
          </div>
        </OriginMenu>
      )}
    </span>
  );
}
export function CustomSelect({ children, onChange, ...props }: ComponentProps<"select">) {
  const ref = useRef<HTMLSelectElement>(null);
  const errorId = useId();
  const options = Children.toArray(children).flatMap((c) => {
    if (!isValidElement<ComponentProps<"option">>(c)) return [];
    const label = Children.toArray(c.props.children).join("");
    return [{ label, value: String(c.props.value ?? label), disabled: c.props.disabled }];
  });
  const [current, setCurrent] = useState(String(props.defaultValue ?? options[0]?.value ?? "")),
    [invalid, setInvalid] = useState(false);
  const value = String(
    props.value ?? (options.some((o) => o.value === current) ? current : (options[0]?.value ?? "")),
  );
  useEffect(() => {
    const el = ref.current!,
      form = el.form;
    function reset() {
      requestAnimationFrame(() => {
        setCurrent(el.value);
        setInvalid(false);
      });
    }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  return (
    <>
      <SearchableCombobox
        required={props.required}
        invalid={invalid}
        errorId={errorId}
        options={options}
        searchable={options.length > 6}
        label={props["aria-label"]}
        value={value}
        disabled={props.disabled}
        choose={(v) => {
          const el = ref.current!;
          el.value = v;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }}
      />
      {/* Native form participation retains required checks, reset and FormData semantics. */}
      <select
        {...props}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        style={{ display: "none" }}
        ref={ref}
        onChange={(e) => {
          onChange?.(e);
          setCurrent(e.target.value);
          setInvalid(!e.target.validity.valid);
        }}
        onInvalid={(e) => {
          e.preventDefault();
          setInvalid(true);
          e.currentTarget.previousElementSibling?.querySelector("button")?.focus();
        }}
      >
        {children}
      </select>
      {invalid && (
        <small id={errorId} role="alert">
          Choose an option.
        </small>
      )}
    </>
  );
}

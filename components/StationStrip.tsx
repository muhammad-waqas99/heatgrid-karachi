"use client";
import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
export function StationStrip({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null),
    drag = useRef({ start: 0, left: 0, x: 0, time: 0, v: 0, active: false, moved: false });
  useEffect(() => {
    const el = root.current!;
    return () => {
      gsap.killTweensOf(el, "scrollLeft");
    };
  }, []);
  return (
    <div
      ref={root}
      className="place-strip"
      role="group"
      aria-label="Nearby stations"
      onKeyDown={(e) => {
        const list = Array.from(e.currentTarget.querySelectorAll("button")),
          i = list.indexOf(e.target as HTMLButtonElement);
        const index = (
          { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: list.length - 1 } as Record<string, number>
        )[e.key];
        if (index === undefined) return;
        e.preventDefault();
        list[index]?.focus({ preventScroll: true });
        list[index]?.scrollIntoView({
          block: "nearest",
          inline: "center",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
      }}
      onPointerDown={(e) => {
        const el = e.currentTarget;
        gsap.killTweensOf(el, "scrollLeft");
        delete el.dataset.drag;
        drag.current = {
          active: e.pointerType === "mouse" && e.button === 0,
          start: e.clientX,
          x: e.clientX,
          left: el.scrollLeft,
          time: e.timeStamp,
          v: 0,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current,
          el = e.currentTarget;
        if (!d.active || (!d.moved && Math.abs(e.clientX - d.start) < 6)) return;
        if (!d.moved) {
          el.setPointerCapture(e.pointerId);
          el.dataset.drag = "true";
          d.moved = true;
        }
        d.v = (d.x - e.clientX) / Math.max(8, e.timeStamp - d.time);
        d.x = e.clientX;
        d.time = e.timeStamp;
        el.scrollLeft = d.left + d.start - e.clientX;
      }}
      onPointerCancel={(e) => {
        drag.current.active = false;
        delete e.currentTarget.dataset.drag;
      }}
      onPointerUp={(e) => {
        const d = drag.current,
          el = e.currentTarget;
        d.active = false;
        if (!d.moved) return;
        if (e.timeStamp - d.time > 90 || matchMedia("(prefers-reduced-motion:reduce)").matches) {
          delete el.dataset.drag;
          return;
        }
        gsap.to(el, {
          scrollLeft: el.scrollLeft + Math.max(-450, Math.min(450, d.v * 145)),
          duration: 0.38,
          ease: "power3.out",
          onComplete: () => {
            delete el.dataset.drag;
          },
        });
      }}
      onClickCapture={(e) => {
        if (e.detail && drag.current.moved) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {children}
    </div>
  );
}

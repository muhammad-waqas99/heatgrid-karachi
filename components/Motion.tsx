"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef, type RefObject } from "react";

gsap.registerPlugin(useGSAP);

export function useEntrance(scope: RefObject<HTMLElement | null>, key: string, selector: string) {
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const targets = Array.from(scope.current?.querySelectorAll(selector) ?? []).slice(0, 10);
        if (!targets.length) return;
        gsap.from(targets, {
          y: 5,
          opacity: 0.72,
          duration: 0.18,
          ease: "power3.out",
          stagger: 0.009,
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope, dependencies: [key, selector], revertOnUpdate: true },
  );
}

export function Count({ value }: { value: number }) {
  const span = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      const node = span.current;
      if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.from(node, {
        opacity: 0.65,
        duration: 0.16,
        ease: "power2.out",
      });
    },
    { scope: span, dependencies: [value], revertOnUpdate: true },
  );
  return (
    <span key={value} ref={span}>
      {value}
    </span>
  );
}

export function usePlot(scope: RefObject<HTMLElement | null>, key: string) {
  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const bars = scope.current?.querySelectorAll(".measure");
      if (!bars?.length) return;
      gsap.from(bars, {
        scaleX: 0,
        transformOrigin: "left center",
        duration: 0.2,
        stagger: 0.012,
        ease: "power3.out",
        clearProps: "transform",
      });
    },
    { scope, dependencies: [key], revertOnUpdate: true },
  );
}

export function Glide({
  selected,
  children,
  className = "",
}: {
  selected: string;
  children: React.ReactNode;
  className?: string;
}) {
  const group = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const node = group.current;
      if (!node) return;
      const measure = () => {
        const active = node.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!active) return;
        node.style.setProperty("--x", active.offsetLeft + "px");
        node.style.setProperty("--y", active.offsetTop + "px");
        node.style.setProperty("--w", active.offsetWidth + "px");
        node.style.setProperty("--h", active.offsetHeight + "px");
      };
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      node.querySelectorAll("button").forEach((b) => observer.observe(b));
      measure();
      return () => observer.disconnect();
    },
    { scope: group, dependencies: [selected], revertOnUpdate: true },
  );
  return (
    <div ref={group} className={"tabs glide " + className}>
      {children}
    </div>
  );
}

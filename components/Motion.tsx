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
          y: 10,
          opacity: 0.35,
          duration: 0.26,
          ease: "power3.out",
          stagger: 0.026,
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
        textContent: 0,
        snap: { textContent: 1 },
        duration: 0.32,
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
        duration: 0.38,
        stagger: 0.03,
        ease: "power3.out",
        clearProps: "transform",
      });
    },
    { scope, dependencies: [key], revertOnUpdate: true },
  );
}

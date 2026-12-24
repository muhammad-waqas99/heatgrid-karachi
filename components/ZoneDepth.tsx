"use client";

import { useEffect, useRef, useState } from "react";
import { Box } from "lucide-react";
import type { CoverageCell } from "@/lib/engine/coverage";

const colors = { good: 0x27ad96, limited: 0xf9b94e, shortage: 0xf07753 };

function describeZones(cells: CoverageCell[]) {
  const west = Math.min(...cells.map(({ zone }) => zone.centerLng));
  const north = Math.max(...cells.map(({ zone }) => zone.centerLat));
  return cells.map(({ zone, classification }) => ({
    id: zone.id,
    classification,
    demand: zone.demand,
    x: (zone.centerLng - west) * 222.39 * Math.cos((north * Math.PI) / 180),
    z: (north - zone.centerLat) * 222.39,
  }));
}

async function renderGrid(canvas: HTMLCanvasElement, key: string, signal: AbortSignal) {
  const three = await import("three");
  if (signal.aborted) return;
  const zones: ReturnType<typeof describeZones> = JSON.parse(key);
  const renderer = new three.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new three.Scene();
  const camera = new three.OrthographicCamera(-5, 5, 5, -5, 0.1, 1000);
  const box = new three.BoxGeometry(0.9, 1, 0.9);
  const paints = Object.values(colors).map((color) => new three.MeshStandardMaterial({ color }));
  const group = new three.Group();
  for (const { x, z, demand, classification } of zones) {
    const bar = new three.Mesh(box, paints[Object.values(colors).indexOf(colors[classification])]);
    bar.scale.y = Math.max(0.02, demand / 38);
    bar.position.set(x, bar.scale.y / 2, z);
    group.add(bar);
  }
  const bounds = new three.Box3().setFromObject(group);
  group.position.sub(bounds.getCenter(new three.Vector3()));
  const radius = bounds.getBoundingSphere(new three.Sphere()).radius;
  camera.position.set(radius * 2, radius * 2.4, radius * 3);
  camera.lookAt(0, 0, 0);
  const sun = new three.DirectionalLight(0xffffff, 2.5);
  sun.position.set(2, 7, 4);
  scene.add(group, sun, new three.AmbientLight(0xffffff, 1.2));
  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const aspect = width / height;
    const extent = radius / Math.min(1, aspect);
    camera.left = -extent * aspect;
    camera.right = extent * aspect;
    camera.top = extent;
    camera.bottom = -extent;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  });
  observer.observe(canvas);
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect();
      box.dispose();
      paints.forEach((paint) => paint.dispose());
      renderer.dispose();
    },
    { once: true },
  );
}

export function ZoneDepth({ cells }: { cells: CoverageCell[] }) {
  const [open, setOpen] = useState(false);
  const [fallback, setFallback] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  const zones = describeZones(cells);
  const key = JSON.stringify(zones);
  useEffect(() => {
    const canvas = ref.current;
    if (!open || !canvas || fallback) return;
    const media = window.matchMedia("(max-width: 760px), (prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    const useStatic = () => {
      if (!controller.signal.aborted) setFallback(true);
    };
    media.addEventListener("change", useStatic, { signal: controller.signal });
    canvas.addEventListener("webglcontextlost", useStatic, { signal: controller.signal });
    if (media.matches || !canvas.getContext("webgl2", { alpha: true, antialias: true })) {
      queueMicrotask(useStatic);
    } else {
      void renderGrid(canvas, key, controller.signal).catch(useStatic);
    }
    return () => controller.abort();
  }, [open, key, fallback]);
  return (
    <div className="stack">
      <button
        className="btn outline"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setFallback(false);
        }}
      >
        <Box size={17} />
        {open ? "Hide demand view" : "Explore 3D demand"}
      </button>
      {open && (
        <figure className="panel">
          <figcaption>Estimated demand by zone · current planning scores</figcaption>
          {fallback ? (
            <div className="static-demand">
              <small>Static view · demand out of 100</small>
              {zones.map(({ id, demand, classification }) => (
                <div className="bar-row" key={id}>
                  <span>
                    {id} · {demand} · {classification}
                  </span>
                  <div className="track">
                    <div
                      className="measure"
                      style={{ width: demand + "%", background: "#" + colors[classification].toString(16) }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <canvas
              ref={ref}
              aria-label="Demand across the planning grid"
              style={{ width: "100%", height: 300 }}
            />
          )}
          <small>
            Height in 3D shows demand out of 100. Teal indicates good coverage, gold limited coverage and
            orange a shortage. See Coverage by zone for exact values.
          </small>
        </figure>
      )}
    </div>
  );
}

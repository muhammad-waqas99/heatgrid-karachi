"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import {
  Scene,
  WebGLRenderer,
  OrthographicCamera,
  DirectionalLight,
  HemisphereLight,
  Vector3,
  Mesh,
  MeshBasicMaterial,
} from "three";
import { buildCity } from "./KarachiGeometry";

export default function KarachiBackdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    if (!el.getContext("webgl2", { alpha: true, antialias: true })) return;
    const renderer = new WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    const scene = new Scene(),
      camera = new OrthographicCamera(-6, 6, 6, -6, 0.1, 64);
    const key = new DirectionalLight(16772557, 2.5),
      rim = new DirectionalLight(10022143, 1.65),
      sky = new HemisphereLight(16383999, 13032419, 1.49);
    key.position.set(-7, 9, 4);
    rim.position.set(4, 6, -7);
    scene.add(key, rim, sky);
    const { pins, disk } = buildCity(scene);
    disk.scale.setScalar(1.81);
    for (const pin of pins) pin.marker.scale.setScalar(pin.s);
    const aim = new Vector3(0, 1.25, 0),
      pose = { angle: 0.39, tilt: 0.423, zoom: 1 };
    let frame = 0,
      active = true;
    function draw() {
      frame = 0;
      if (!active || document.hidden) return;
      camera.position.setFromSphericalCoords(25, Math.PI / 2 - pose.tilt, pose.angle).add(aim);
      camera.lookAt(aim);
      camera.zoom = pose.zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      disk.position.set(-1.69, 2.25, -7.55).applyQuaternion(camera.quaternion).add(aim);
      for (const pin of pins) pin.marker.quaternion.copy(camera.quaternion);
      renderer.render(scene, camera);
      el.dataset.ready = "true";
    }
    function schedule() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function size() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, w < 720 ? 1.1 : 1.5));
      renderer.setSize(w, h, false);
      const span = Math.max(10.95, (8.5 * w) / h);
      camera.left = -span / 2;
      camera.right = span / 2;
      camera.top = (span * h) / w / 2;
      camera.bottom = -camera.top;
      schedule();
    }
    function light() {
      const dark = (document.documentElement.dataset.theme ?? (scheme.matches ? "dark" : "light")) === "dark";
      key.color.set(dark ? 16768938 : 16772557);
      key.intensity = dark ? 1.84 : 2.5;
      rim.color.set(dark ? 8051685 : 10022143);
      rim.intensity = dark ? 2.25 : 1.65;
      sky.color.set(dark ? 12971775 : 16383999);
      sky.groundColor.set(dark ? 7574689 : 13032419);
      sky.intensity = dark ? 1.18 : 1.49;
      schedule();
    }
    function move(e: PointerEvent) {
      if (reduced.matches || e.pointerType !== "mouse" || document.hidden) return;
      gsap.to(pose, {
        angle: 0.39 + (e.clientX / innerWidth - 0.5) * 0.24,
        tilt: 0.423 + (e.clientY / innerHeight - 0.5) * 0.07,
        duration: 1.25,
        ease: "power3.out",
        overwrite: "auto",
        onUpdate: schedule,
      });
    }
    function motion() {
      gsap.killTweensOf(pose);
      Object.assign(pose, { angle: 0.39, tilt: 0.423, zoom: 1 });
      if (!reduced.matches)
        gsap.from(pose, { angle: 0.11, zoom: 0.9, duration: 2.3, ease: "power3.out", onUpdate: schedule });
      schedule();
    }
    function lost(e: Event) {
      e.preventDefault();
      active = false;
      delete el.dataset.ready;
    }
    function restored() {
      active = true;
      size();
    }
    const observer = new ResizeObserver(size),
      themes = new MutationObserver(light);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    observer.observe(el);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("pointermove", move);
    scheme.addEventListener("change", light);
    reduced.addEventListener("change", motion);
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    size();
    light();
    motion();
    return () => {
      active = false;
      gsap.killTweensOf(pose);
      cancelAnimationFrame(frame);
      observer.disconnect();
      themes.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("pointermove", move);
      scheme.removeEventListener("change", light);
      reduced.removeEventListener("change", motion);
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      scene.traverse((node) => {
        if (node instanceof Mesh) {
          node.geometry.dispose();
          const mat = node.material as MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      });
      renderer.dispose();
    };
  }, []);
  return <canvas aria-hidden ref={canvas} />;
}

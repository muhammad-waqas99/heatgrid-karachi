/* eslint-disable @typescript-eslint/no-unused-expressions -- Preserve sequencing from the compiled Showcase model. */
// Original procedural overview extracted from public/showcase/index.html.
// Keep caches and the seeded generator local so remounting reproduces the same city.
import {
  Group,
  Color,
  Object3D,
  BoxGeometry,
  SphereGeometry,
  CylinderGeometry,
  RingGeometry,
  CatmullRomCurve3,
  Vector3,
  TubeGeometry,
  ExtrudeGeometry,
  Matrix4,
  BufferAttribute,
  Mesh,
  Shape,
  PlaneGeometry,
  MeshBasicMaterial,
  CanvasTexture,
  BufferGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  DoubleSide,
  MeshStandardMaterial,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export function buildCity(scene) {
  const tau = Math.PI * 2,
    shapes = new Map(),
    colors = new Map(),
    patches = [];
  let seed = 183;
  const Zn = 16774623,
    Jn = 16775660,
    Rf = 14206112,
    jc = 14800062,
    th = 33396,
    go = 16755745,
    js = 1191737,
    Yb = 1472417;
  function random() {
    return ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  }
  function group(s, t = 0, e = 0, n = 0, i = 0) {
    let r = new Group();
    return (s.add(r), r.position.set(t, e, n), (r.rotation.y = i), r);
  }
  function radial(s, t, e, n = 0) {
    return group(s, Math.sin(t) * e, n, Math.cos(t) * e, t);
  }
  function geometry(s, t) {
    return (shapes.has(s) || shapes.set(s, t()), shapes.get(s));
  }
  function part(s, t, e, n, i, r, a = 1, o = 1, l = 1) {
    colors.has(e) || colors.set(e, new Color(e));
    let c = new Object3D();
    return (
      c.position.set(n, i, r),
      c.scale.set(a, o, l),
      (c.userData = { geometry: t, color: colors.get(e) }),
      s.add(c),
      c
    );
  }
  function box(s, t, e, n, i, r, a, o, l = 0) {
    let c = l
      ? geometry([r, a, o, l].join(), () => new RoundedBoxGeometry(r, a, o, 1, l))
      : geometry("cube", () => new BoxGeometry());
    return l ? part(s, c, t, e, n, i) : part(s, c, t, e, n, i, r, a, o);
  }
  function sphere(s, t, e, n, i, r, a = r, o = r, l = 9) {
    return part(
      s,
      geometry("sphere" + l, () => new SphereGeometry(1, l, Math.max(6, l / 2))),
      t,
      e,
      n,
      i,
      r,
      a,
      o,
    );
  }
  function cylinder(s, t, e, n, i, r, a, o = r, l = 12) {
    return part(
      s,
      geometry("c" + l + "-" + o / r, () => new CylinderGeometry(o / r, 1, 1, l)),
      t,
      e,
      n,
      i,
      r,
      a,
      r,
    );
  }
  function ring(s, t, e, n, i, r, a = 0, o = tau) {
    let l = geometry(
        ["r", e, n, o].join(),
        () => new RingGeometry(e - n / 2, e + n / 2, Math.max(6, Math.ceil((160 * o) / tau)), 1, 0, o),
      ),
      c = part(s, l, t, 0, r + i, 0);
    return ((c.rotation.x = -Math.PI / 2), (c.rotation.z = a), c);
  }
  function tube(s, t, e, n, i = 5) {
    let r = new CatmullRomCurve3(e.map((a) => new Vector3(...a)));
    return part(s, new TubeGeometry(r, i, n, 7, !1), t, 0, 0, 0);
  }
  function extrude(s, t, e, n, i = 0) {
    let r = new ExtrudeGeometry(e, {
      depth: n,
      bevelEnabled: i > 0,
      bevelSegments: 3,
      bevelSize: i,
      bevelThickness: i,
      curveSegments: 7,
    });
    return part(s, r, t, 0, 0, 0);
  }
  function merge(s, t, e = !0) {
    s.updateWorldMatrix(!0, !0);
    let n = s.matrixWorld.clone().invert(),
      i = [];
    (s.traverse((o) => {
      let { geometry: l, color: c } = o.userData;
      if (!l) return;
      let h = l.index ? l.toNonIndexed() : l.clone();
      (h.deleteAttribute("uv"), h.applyMatrix4(new Matrix4().multiplyMatrices(n, o.matrixWorld)));
      let u = h.attributes.position.count,
        f = new Float32Array(u * 3);
      for (let d = 0; d < u; d++) c.toArray(f, d * 3);
      (h.setAttribute("color", new BufferAttribute(f, 3)), i.push(h));
    }),
      s.clear());
    let r = mergeGeometries(i);
    for (let o of i) o.dispose();
    let a = new Mesh(r, t);
    return ((a.castShadow = e), (a.receiveShadow = !0), s.add(a), s);
  }
  function clearCache() {
    for (let s of shapes.values()) s.dispose();
    (shapes.clear(), colors.clear());
  }
  function tr(s, t) {
    let e = new Shape();
    return (
      e.moveTo(-s, 0),
      e.lineTo(-s, t * 0.59),
      e.bezierCurveTo(-s, t * 0.81, -s * 0.42, t * 0.894, 0, t),
      e.bezierCurveTo(s * 0.42, t * 0.894, s, t * 0.81, s, t * 0.59),
      e.lineTo(s, 0),
      e.closePath(),
      e
    );
  }
  function fn(s, t, e, n, i = 0.7) {
    patches.push({ x: s, z: t, w: e, d: n, alpha: i });
  }
  function shadows(s) {
    let t = document.createElement("canvas");
    t.width = t.height = 1024;
    let e = t.getContext("2d");
    (e.scale(100, 100), e.translate(5.12, 5.12), e.beginPath(), e.arc(0, 0, 5.045, 0, tau), e.clip());
    for (let i of patches) {
      (e.save(), e.translate(i.x, i.z), e.scale(i.w, i.d));
      let r = e.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      (r.addColorStop(0, "rgba(2,20,24," + i.alpha + ")"),
        r.addColorStop(0.49, "rgba(2,20,24," + i.alpha * 0.41 + ")"),
        r.addColorStop(1, "rgba(2,20,24,0)"),
        (e.fillStyle = r),
        e.fillRect(-1, -1, 2, 2),
        e.restore());
    }
    patches.length = 0;
    let n = new Mesh(
      new PlaneGeometry(10.24, 10.24),
      new MeshBasicMaterial({ map: new CanvasTexture(t), transparent: !0, depthWrite: !1 }),
    );
    ((n.rotation.x = -Math.PI / 2), (n.position.y = 0.051), s.add(n));
  }
  function Zb(s) {
    fn(0, 0, 2.52, 2.52, 1);
    for (let n of [-1.28, 1.28]) for (let i of [-1.28, 1.28]) fn(n, i, 0.77, 0.77, 0.88);
    for (let n = 0; n < 4; n++) {
      let i = 3.15 - 0.12 * n;
      box(s, n === 3 ? Jn : jc, 0, 0.04 + 0.065 * n, 0, i, 0.083, i, 0.018);
    }
    let t = group(s, 0, 0.27);
    for (let n = 0; n < 4; n++) {
      let i = radial(t, (n * tau) / 4, 1.343);
      ((i.rotation.order = "YXZ"), (i.rotation.x = -0.126));
      let r = new Shape();
      (r.moveTo(-1.338, 0),
        r.lineTo(-1.079, 2.16),
        r.lineTo(1.079, 2.16),
        r.lineTo(1.338, 0),
        r.lineTo(0.405, 0),
        r.lineTo(0.405, 0.91),
        r.bezierCurveTo(0.405, 1.257, 0.17, 1.36, 0, 1.525),
        r.bezierCurveTo(-0.17, 1.36, -0.405, 1.257, -0.405, 0.91),
        r.lineTo(-0.405, 0),
        r.closePath());
      let a = extrude(i, Jn, r, 0.182, 0.005);
      a.position.z = -0.18;
      let o = a.userData.geometry.attributes.position;
      for (let c = 0; c < o.count; c++) {
        let h = o.getX(c);
        Math.abs(h) > 1 && o.setX(c, h - Math.sign(h) * (0.184 - o.getZ(c)));
      }
      let l = group(i, 0, 0.005, -0.204);
      (extrude(l, 5390384, tr(0.44, 1.58), 0.024),
        extrude(l, 2701113, tr(0.34, 1.37), 0.032),
        extrude(l, 1056548, tr(0.29, 1.24), 0.037));
      for (let c = -4; c <= 4; c++) box(l, 9269054, c * 0.057, 0.383, 0.04, 0.009, 0.766, 0.012);
      for (let c = 0; c < 7; c++) box(l, 10125902, 0, c * 0.118, 0.04, 0.57, 0.011, 0.011);
      for (let c of [-1, 1])
        for (let h = 0; h < 11; h++) {
          let u = 0.08 + h * 0.18,
            f = 1.33 - u * 0.122,
            d = u < 1.54 ? 0.42 : 0;
          box(i, 14800838, (c * (f + d)) / 2, u, 0, f - d, 0.006, 0.003);
        }
      for (let c = -2; c <= 2; c++) box(i, Rf, c * 0.12, 1.79, 0.006, 0.036, 0.045, 0.012);
      for (let c = 0; c < 6; c++) box(i, Zn, 0, -0.022 - c * 0.026, 0.2 + c * 0.052, 1.13, 0.045, 0.065);
      box(i, Rf, 0, 2.122, 0, 2.205, 0.024, 0.038);
    }
    for (let n of [-1, 1])
      for (let i of [-1, 1])
        box(t, Zn, 1.214 * n, 1.06, 1.214 * i, 0.074, 2.173, 0.074, 0.008).quaternion.setFromUnitVectors(
          new Vector3(0, 1, 0),
          new Vector3(-0.12 * n, 1, -0.12 * i).normalize(),
        );
    (box(t, Jn, 0, 2.154, 0, 2.23, 0.085, 2.23, 0.02),
      cylinder(t, Rf, 0, 2.203, 0, 1.005, 0.056, 1.005, 64),
      cylinder(t, Zn, 0, 2.33, 0, 0.942, 0.246, 0.942, 64));
    for (let n = 0; n < 16; n++) {
      let i = radial(t, (tau * n) / 16, 0.937, 2.22);
      extrude(i, 6124653, tr(0.045, 0.164), 0.01);
    }
    cylinder(t, Jn, 0, 2.45, 0, 0.973, 0.055, 0.961, 72);
    let e = new SphereGeometry(0.935, 40, 18, 0, tau, 0, Math.PI / 2);
    (part(t, e, Jn, 0, 2.46, 0, 1, 0.9, 1), cylinder(t, go, 0, 3.31, 0, 0.05, 0.07, 0.018));
  }
  function If(s, t, e, n, i, r, a) {
    fn(t, e, n * 1.01, r * 1.08, 0.88);
    let o = group(s, t, 0.035, e),
      l = [1471609, 3563891, 5742758, 4163976][a % 4],
      c = [15193788, 15854552, 14730653, 16052195][a % 4],
      h = Math.floor(i / 0.223);
    box(o, l, 0, i / 2, 0, n, i, r);
    for (let u = 0; u <= h; u++) {
      let f = (u * i) / h;
      if ((box(o, c, 0, f, 0, n + 0.048, a === 1 ? 0.023 : 0.065, r + 0.048), u !== h && a !== 1))
        for (let d of [-1, 1])
          for (let p = 0; p < 3; p++)
            random() < 0.23 &&
              box(
                o,
                random() < 0.4 ? 16367728 : 9881028,
                (p - 1) * n * 0.25,
                f + 0.11,
                d * (r / 2 + 0.002),
                n * 0.19,
                0.105,
                0.008,
              );
    }
    for (let u of [-1, 1])
      for (let f = 0; f <= 4; f++) {
        let d = a === 1 ? 0.017 : f === 0 || f === 4 ? 0.084 : 0.034;
        (box(o, c, (f / 4 - 0.5) * n, i / 2, (u * r) / 2, d, i, 0.053),
          box(o, c, (u * n) / 2, i / 2, (f / 4 - 0.5) * r, 0.054, i, d));
      }
    (box(o, c, 0, i + 0.06, 0, n + 0.028, 0.127, r + 0.028, 0.015),
      box(o, 10919560, 0, i + 0.128, 0, n - 0.094, 0.015, r - 0.094),
      box(o, c, -n * 0.1, i + 0.22, 0, n * 0.52, 0.18, r * 0.44),
      i > 2.5
        ? (cylinder(o, js, 0, i + 0.56, 0, 0.016, 0.53, 0.01, 8),
          sphere(o, go, 0, i + 0.84, 0, 0.028),
          box(o, Zn, -n * 0.33, i * 0.51, 0, 0.13, i * 1.09, r + 0.09))
        : cylinder(o, 3503479, n * 0.24, i + 0.22, 0.13, 0.1, 0.18, 0.1, 12));
  }
  function Jb(s) {
    [
      [-3.78, -2.32, 0.77, 1.06, 0.6, 2],
      [-3.13, -3.15, 0.8, 1.3, 0.73, 0],
      [-2.15, -3.86, 0.92, 1.53, 0.8, 1],
      [-1.14, -4.25, 0.76, 0.92, 0.66, 2],
      [-0.27, -4.46, 0.82, 0.77, 0.68, 3],
      [0.69, -4.35, 0.79, 1.47, 0.72, 0],
      [1.6, -4.12, 0.75, 2.31, 0.76, 1],
      [2.46, -3.55, 0.73, 3.13, 0.91, 3],
      [3.23, -2.94, 0.67, 2.11, 0.74, 1],
      [3.87, -2.2, 0.65, 1.52, 0.62, 2],
      [-4.42, -0.98, 0.7, 0.93, 0.7, 1],
      [4.39, -1.12, 0.7, 1.14, 0.78, 3],
    ].forEach((e) => If(s, ...e));
  }
  function xo(s, t, e, n) {
    fn(t, e, n * 0.52, n * 0.41, 0.62);
    let i = group(s, t, 0.04, e, random() * tau);
    i.scale.setScalar(n);
    let r = [7095839, 11106115, 8999473];
    for (let o = 0; o < 8; o++) {
      let l = 0.046 - 0.0023 * o;
      cylinder(i, r[o % 3], 0.09 * (o / 8) ** 2, (o + 0.5) * 0.116, 0, l, 0.125, l * 0.885, 8).rotation.z =
        -o * 0.021;
    }
    let a = [32864, 2197570, 8500028, 5547074, 750927];
    for (let o = 0; o < 13; o++) {
      let f = function (p, _) {
          let m = Math.sin(Math.PI * p);
          return [_ * m * 0.078, 0.178 * m - 0.115 * p - 0.045 * Math.abs(_) * m, h * p];
        },
        l = group(i, 0.08, 0.922, 0, o * 2.4),
        c = o / 12;
      l.rotation.x = -c * 0.94;
      let h = (0.45 + random() * 0.14) * (1 - c * 0.38),
        u = [];
      for (let p = 0; p < 7; p++)
        for (let _ of [-1, 1]) {
          let m = p / 7,
            g = (p + 1) / 7;
          u.push(...f(m, 0), ...f(g, 0), ...f(g, _), ...f(m, 0), ...f(g, _), ...f(m, _));
        }
      let d = new BufferGeometry();
      (d.setAttribute("position", new Float32BufferAttribute(u, 3)),
        d.computeVertexNormals(),
        part(l, d, a[(o + Math.floor(random() * 3)) % 5], 0, 0, 0));
    }
  }
  function $b(s) {
    [
      [-2.48, 1.03, 1.22],
      [-2.02, 1.88, 1.02],
      [-1.32, -2.44, 1.23],
      [2.42, -0.96, 1.55],
      [2.16, -1.81, 0.95],
      [-1.21, 2.53, 0.84],
      [1.23, 2.53, 0.88],
      [4.55, -0.295, 1.1],
      [3.95, 2.31, 1.21],
      [-4.49, -0.46, 1.27],
      [-4.1, 1.77, 1.22],
      [-3.61, 2.64, 1.2],
      [3.44, 3.06, 1],
      [2.44, 3.86, 0.72],
      [-2.54, 3.8, 0.95],
    ].forEach((e) => xo(s, ...e));
    for (let e = 0; e < 86; e++) {
      let n = random() * tau,
        i = e % 2 ? 4.65 + random() * 0.16 : 2.53 + random() * 0.31;
      if (
        (i < 3 && (n < 1.68 || n > 5.86 || Math.abs(n - Math.PI) < 0.29 || Math.abs(n - 4.19) < 0.45)) ||
        (i > 4 && (Math.cos(n) < -0.18 || Math.abs(Math.sin(n)) < 0.28))
      )
        continue;
      let r = 0.09 + random() * 0.18;
      (fn(Math.sin(n) * i, Math.cos(n) * i, r * 1.62, r * 1.63, 0.84),
        sphere(
          s,
          [3176522, 7576375, 3638873, 4036415, 10074191][e % 5],
          Math.sin(n) * i,
          0.06 + r * 0.45,
          Math.cos(n) * i,
          r,
          r * 1.2,
          r,
          8,
        ));
    }
    for (let e of [-1, 1]) {
      box(s, 4816441, e * 0.88, 0.123, 2.24, 0.22, 0.22, 1.05, 0.05);
      for (let n = 0; n < 6; n++) sphere(s, 8628539, e * 0.88, 0.194, 1.83 + n * 0.16, 0.14, 0.11, 0.13, 8);
    }
  }
  function Lf(s) {
    let t = [
      [5.03, -0.62, 0.24, 1059889],
      [5.19, -0.474, 0.09, 2778208],
      [5.23, -0.397, 0.068, 15972440],
      [5.225, -0.232, 0.27, 551012],
      [5.2, -0.089, 0.062, 4694931],
      [5.15, -0.023, 0.088, 14996659],
    ];
    for (let [e, n, i, r] of t) cylinder(s, r, 0, n, 0, e, i, e, 160);
    for (let e = 0; e < 160; e++) {
      let n = radial(s, (tau * e) / 160, 5.227, -0.235);
      box(n, e % 5 === 0 ? 16766854 : 5808277, 0, 0, 0, 0.019, e % 5 === 0 ? 0.135 : 0.067, 0.009);
    }
  }
  function Kb(s) {
    (Lf(s),
      ring(s, 6398851, 4.62, 0.64, 0, 0.022),
      ring(s, 2505800, 3.71, 1.06, 0, 0.025),
      ring(s, 8829050, 1.49, 2.98, 0, 0.025));
    for (let t of [3.24, 4.18]) {
      ring(s, 16768416, t, 0.022, 0, 0.032);
      for (let e = 0; e < 84; e++) {
        let n = radial(s, (e * tau) / 84, t === 3.24 ? 3.15 : 4.27, 0.046);
        box(n, e % 2 === 0 ? Zn : js, 0, 0, 0, (tau * (t === 3.24 ? 3.15 : 4.27)) / 84, 0.055, 0.094);
      }
    }
    for (let t = 0; t < 55; t++) ring(s, Zn, 3.71, 0.029, 0, 0.033, (tau * t) / 55, 0.058);
    for (let t of [0, 1.65, 3.24, 4.64])
      for (let e = -3; e <= 3; e++) {
        let n = radial(s, t + e * 0.029, 3.71);
        box(n, Jn, 0, 0.04, 0, 0.061, 0.01, 0.798);
      }
    for (let t of [-1, 1]) {
      (box(s, jc, t * 0.48, 0.042, 2.28, 0.4, 0.065, 1.3),
        box(s, 2996943, t * 0.48, 0.079, 2.28, 0.332, 0.021, 1.22));
      for (let e = 0; e < 4; e++) {
        let n = 1.91 + 0.24 * e;
        (cylinder(s, Jn, t * 0.48, 0.131, n, 0.018, 0.108, 0.009, 7),
          sphere(s, 12777983, t * 0.48, 0.192, n, 0.021));
      }
    }
    box(s, jc, 0, 0.052, 2.29, 0.5, 0.06, 1.45);
    for (let t = 0; t < 10; t++) {
      let e = (t * tau) / 10 + 0.05;
      if (Math.cos(e) < -0.22 || t === 2) continue;
      let n = radial(s, e, 4.34);
      (cylinder(n, js, 0, 0.393, 0, 0.018, 0.752, 0.014, 8),
        cylinder(n, js, 0, 0.089, 0, 0.04, 0.09),
        tube(
          n,
          js,
          [
            [0, 0.735, 0],
            [0, 0.804, -0.052],
            [0, 0.828, -0.16],
          ],
          0.014,
          6,
        ),
        box(n, js, 0, 0.825, -0.194, 0.072, 0.043, 0.156, 0.012),
        box(n, 16768649, 0, 0.8, -0.194, 0.069, 0.014, 0.13));
    }
  }
  function droplet(s, t, e, n, i, r) {
    let a = new Shape();
    (a.moveTo(0, 1.48),
      a.bezierCurveTo(0.35, 0.87, 0.93, 0.36, 0.93, -0.14),
      a.bezierCurveTo(0.93, -1.4, -0.93, -1.4, -0.93, -0.14),
      a.bezierCurveTo(-0.93, 0.36, -0.35, 0.87, 0, 1.48));
    let o = extrude(s, r, a, 0.075, 0.028);
    return (o.scale.setScalar(i), o.position.set(t, e, n), o);
  }
  function camp(s) {
    box(s, Zn, 0, 0.068, 0, 1.45, 0.12, 0.95, 0.035);
    for (let e of [-0.605, 0.605])
      for (let n of [-0.34, 0.34]) cylinder(s, Jn, e, 0.589, n, 0.023, 0.95, 0.023, 12);
    let t = new CylinderGeometry(0.11, 0.79, 0.43, 4, 1, !1, Math.PI / 4);
    (part(s, t, th, 0, 1.18, 0, 1.32, 1, 0.864),
      box(s, th, 0, 0.942, 0, 1.489, 0.183, 0.974, 0.018),
      box(s, Zn, 0, 0.848, 0, 1.494, 0.028, 0.973),
      droplet(s, 0, 0.932, 0.491, 0.062, Jn));
    for (let e = -1; e <= 1; e += 2)
      (box(s, 7462598, e * 0.373, 0.948, 0.492, 0.408, 0.014, 0.006),
        box(s, Zn, e * 0.39, 0.274, 0.145, 0.043, 0.291, 0.04));
    (box(s, Zn, 0, 0.425, 0.125, 0.984, 0.061, 0.37, 0.012),
      box(s, 29799, 0, 0.287, 0.278, 0.974, 0.262, 0.035),
      droplet(s, 0, 0.28, 0.302, 0.079, Jn));
    for (let e of [-0.29, 0.27])
      (cylinder(s, Yb, e, 0.609, 0.135, 0.119, 0.302, 0.119),
        cylinder(s, 4106197, e, 0.63, 0.135, 0.12, 0.146),
        cylinder(s, Zn, e, 0.772, 0.135, 0.13, 0.039),
        cylinder(s, Jn, e, 0.512, 0.254, 0.023, 0.052),
        box(s, 16643033, e, 0.509, 0.249, 0.044, 0.023, 0.072));
    (cylinder(s, go, 0, 1.483, 0, 0.011, 0.288), box(s, go, 0.098, 1.546, 0, 0.196, 0.134, 0.012));
  }
  function vehicle(s, t) {
    let e = t === "truck",
      n = e ? 38532 : t === "taxi" ? go : 14767925,
      i = e ? 1.03 : 0.654;
    for (let a of [-1, 1])
      for (let o of [-1, 1]) {
        let l = group(s, a * i * 0.315, 0.15, o * 0.176);
        ((l.rotation.x = Math.PI / 2),
          cylinder(l, 1319204, 0, 0, 0, 0.088, 0.064, 0.088, 16),
          cylinder(l, jc, 0, 0, 0, 0.046, 0.069, 0.046, 12));
      }
    box(s, n, 0, 0.244, 0, i, 0.187, 0.386, 0.034);
    let r = e ? 0.306 : -0.03;
    (box(s, js, r, 0.405, 0, 0.371, 0.185, 0.349, 0.038), box(s, n, r, 0.508, 0, 0.391, 0.06, 0.385, 0.023));
    for (let a of [-1, 1])
      (box(s, n, r, 0.405, a * 0.175, 0.028, 0.181, 0.018),
        box(s, 16772539, i * 0.5, 0.251, a * 0.116, 0.015, 0.055, 0.086));
    e
      ? (box(s, Jn, -0.203, 0.482, 0, 0.617, 0.471, 0.427, 0.034),
        droplet(s, -0.203, 0.47, 0.216, 0.111, th),
        (droplet(s, -0.203, 0.47, -0.216, 0.111, th).rotation.y = Math.PI))
      : box(s, Zn, -0.053, 0.552, 0, 0.104, 0.049, 0.124, 0.016);
  }
  function marker(s, t) {
    let e = new Shape();
    (e.moveTo(0, -0.74),
      e.bezierCurveTo(-0.13, -0.58, -0.5, -0.16, -0.5, 0.178),
      e.bezierCurveTo(-0.5, 0.845, 0.5, 0.845, 0.5, 0.178),
      e.bezierCurveTo(0.5, -0.16, 0.13, -0.58, 0, -0.74),
      (extrude(s, t, e, 0.117, 0.058).position.z = -0.06),
      droplet(s, 0, 0.14, 0.121, 0.259, 16777215));
    let n = extrude(s, 14024703, e, 0.029, 0.084);
    n.position.z = -0.114;
  }
  function sunDisk(s) {
    let t = new SphereGeometry(1, 36, 18),
      e = [],
      n = new Color("#ff5911"),
      i = new Color("#ffcf53");
    for (let r = 0; r < t.attributes.position.count; r++) {
      let a = t.attributes.position.getY(r),
        o = n.clone().lerp(i, (a + 1) * 0.5);
      e.push(o.r, o.g, o.b);
    }
    (t.setAttribute("color", new Float32BufferAttribute(e, 3)),
      s.add(new Mesh(t, new MeshBasicMaterial({ vertexColors: !0 }))));
  }
  function overview(s) {
    let t = new MeshLambertMaterial({ vertexColors: !0, side: DoubleSide }),
      e = new MeshStandardMaterial({ vertexColors: !0, roughness: 0.31, metalness: 0.04, side: DoubleSide }),
      n = group(s),
      i = group(n);
    (Kb(i), merge(i, t));
    for (let o of [Jb, Zb, $b]) {
      let l = group(n);
      (o(l), merge(l, t));
    }
    for (let [o, l, c, h] of [
      [2.12, 1.15, 0.48, 1],
      [-2.14, -1.22, -0.73, 0.92],
    ]) {
      fn(o, l, 1.16, 0.92, 0.85);
      let u = group(n, o, 0.026, l, c);
      (u.scale.setScalar(h), camp(u), merge(u, t));
    }
    shadows(i);
    for (let [o, l, c] of [
      [0.36, 3.935, "taxi"],
      [1.29, 3.489, "truck"],
      [-0.89, 3.52, "taxi"],
      [2.09, 3.93, "taxi"],
      [-1.73, 3.93, "car"],
      [-0.248, 3.49, "car"],
    ]) {
      let h = group(n, 0, -0.013),
        u = radial(h, 0, l);
      (l < 3.7 && (u.rotation.y = Math.PI), vehicle(u, c), merge(u, e), (h.rotation.y = o));
    }
    let r = [];
    for (let [o, l, c, h, u] of [
      [2.43, 2.377, 1.06, 0.8, 43408],
      [-2.39, 2.27, -1.11, 0.7, 34747],
      [-1.76, 1.82, 2.08, 0.604, 40322],
    ]) {
      let f = group(n, o, l, c);
      (marker(f, u), merge(f, e, !1));
      let d = group(n, o, 0.067, c);
      (ring(d, 1434574, 0.306, 0.04, 0.007, 0),
        ring(d, 16449531, 0.38, 0.018, 0.007, 0),
        merge(d, t, !1),
        r.push({ marker: f, s: h }));
    }
    let a = group(s);
    return (sunDisk(a), clearCache(), { city: n, standard: t, pins: r, disk: a });
  }
  return overview(scene);
}

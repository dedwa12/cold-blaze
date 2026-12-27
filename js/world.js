// World: trail layout, terrain, forest, shelters, sky, weather and the painterly post pass.
import * as THREE from './three.module.min.js';
const { sin, cos, tanh, abs, max, min, floor, PI, hypot, random } = Math;

export const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const i = floor(x), j = floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b) * 2 - 1;
}

/* ---------- Trail layout. d = metres walked north, u = metres right of the trail ---------- */
export const STOPS = [0, 280, 600, 960, 1360, 1800];
export const SHELTERS = [
  { name: 'Laurel Hollow', side: 1 }, { name: 'Tin Cup Gap', side: -1 }, { name: 'Widow’s Bald', side: 1 },
  { name: 'Lantern Knob', side: -1 }, { name: 'Last Fire Lookout', side: 1 },
];
export const cx = d => 26 * sin(d * .011) + 13 * (sin(d * .027 + 1.3) - sin(1.3));
const base = d => 16 * sin(d * .0058) + 5 * sin(d * .019 + 2) + d * .012;
SHELTERS.forEach((s, i) => {
  s.d = STOPS[i + 1]; s.u = s.side * 14; s.x = cx(s.d) + s.u; s.z = -s.d; s.y = base(s.d) + .1;
  // the fire ring sits between the open side of the lean-to and the trail
  s.fx = s.x - s.side * 5.2; s.fz = s.z; s.i = i;
});
function rawHeight(d, u) {
  const x = cx(d) + u, a = max(0, abs(u) - 3.5), side = sin(d * .0043 + .6);
  return base(d) + tanh(a / 45) * 24 * (u > 0 ? side : -side)
    + (noise(x * .035, d * .035) * 5 + noise(x * .11 + 9, d * .11) * 1.4) * smooth(0, 16, a)
    + noise(x * .45, d * .45) * .13 - .28 * (1 - smooth(.6, 2.6, abs(u)));
}
export function height(x, z) {
  const d = -z, u = x - cx(d); let h = rawHeight(d, u);
  for (const s of SHELTERS) if (abs(s.d - d) < 26) { const r = hypot(x - s.x, z - s.z); if (r < 25) h = lerp(s.y, h, smooth(11, 25, r)); }
  return h;
}
export const trailPos = (d, u = 0) => ({ x: cx(d) + u, z: -d });
export const trailU = (x, z) => x - cx(-z);

/* ---------- Tiny geometry builder with vertex colours ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h);
export class Build {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, k, l = k, m = k) { this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); this.c.push(k.r, k.g, k.b, l.r, l.g, l.b, m.r, m.g, m.b); }
  limb(a, b, r1, r2, n, col, top = null) {
    const dir = b.clone().sub(a).normalize(), s = abs(dir.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), e = s.clone().cross(dir).normalize(), f = dir.clone().cross(e);
    const ring = (o, r) => Array.from({ length: n }, (_, i) => { const t = i / n * PI * 2; return o.clone().addScaledVector(e, cos(t) * r).addScaledVector(f, sin(t) * r); });
    const A = ring(a, r1), B = ring(b, r2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ny = A[i].y + A[j].y - 2 * a.y, k = top && ny > r1 * .7 ? top : col;
      this.tri(A[i], A[j], B[i], k); this.tri(A[j], B[j], B[i], k);
    }
    return this;
  }
  blob(o, sx, sy, sz, col, jit = .12, det = 1, top = null, seed = 1) {
    const g = new THREE.IcosahedronGeometry(1, det), q = g.attributes.position, R = [];
    for (let i = 0; i < q.count; i++) { const v = V(q.getX(i), q.getY(i), q.getZ(i)); const k = 1 + jit * noise(v.x * 2.3 + seed * 7, v.y * 2.3 + v.z * 3.1); R.push(v.multiplyScalar(k)); }
    for (let i = 0; i < R.length; i += 3) { const k = top && (R[i].y + R[i + 1].y + R[i + 2].y) / 3 > .38 ? top : col; const t = [0, 1, 2].map(j => V(o.x + R[i + j].x * sx, o.y + R[i + j].y * sy, o.z + R[i + j].z * sz)); this.tri(t[0], t[1], t[2], k); }
    return this;
  }
  box(x, y, z, w, h, l, col, top = col) {
    const P = (a, b, c) => V(x + a * w / 2, y + b * h / 2, z + c * l / 2), q = (a, b, c, d, k) => { this.tri(a, b, c, k); this.tri(a, c, d, k); };
    q(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), top); q(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), col);
    q(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), col); q(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), col);
    q(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), col); q(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), col);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); return g;
  }
}
export { V, C };
const SNOW = C('#e4edf3'), SNOWB = C('#b9cddc'), BARK = C('#3b3230'), BARK2 = C('#564a45'), WOOD = C('#6b4a35'), WOOD2 = C('#80583c'), ROCK = C('#59616b');

function spruce(seed, h, n = 8, m = 7) { // n tiers of m boughs: 8x7 up close, 4x4 far away
  const r = rng(seed), b = new Build();
  b.limb(V(0, -.6, 0), V(0, h * .9, 0), h * .028, .03, 5, BARK);
  const greens = ['#1c3438', '#254144', '#1a2f38'].map(C);
  for (let t = 0; t < n; t++) {
    const f = t / (n - 1), y = lerp(h * .13, h * .86, f), R = lerp(h * .24, h * .045, Math.pow(f, .85)) * (.88 + r() * .24), rise = h * (n > 5 ? .15 : .24), off = r() * 6;
    const top = V(0, y + rise, 0), P = [], ga = greens[floor(r() * 3)];
    for (let i = 0; i < m * 2; i++) { const a = off + i / (m * 2) * PI * 2, out = i % 2 ? .6 : 1, q = R * out * (.82 + r() * .32); P.push(V(cos(a) * q, y - (i % 2 ? -.12 : .1 + r() * .28) * h * .07, sin(a) * q)); }
    for (let i = 0; i < m * 2; i++) {
      const snowy = r() < .62, p = P[i], q = P[(i + 1) % (m * 2)], mid = top.clone().lerp(p, .55), mid2 = top.clone().lerp(q, .55), s = snowy ? SNOW : ga.clone().lerp(SNOWB, .25);
      b.tri(top, mid2, mid, s); b.tri(mid, mid2, p, s, s, ga); b.tri(mid2, q, p, s, ga, ga);
    }
  }
  return b.geo();
}
function hardwood(seed, h, depth = 4) {
  const r = rng(seed), b = new Build();
  const grow = (a, dir, len, rad, dep) => {
    const e = a.clone().addScaledVector(dir, len), r2 = rad * .66;
    b.limb(a, e, rad, r2, dep > 2 && depth > 3 ? 6 : 3, dep > 2 ? BARK2 : BARK, abs(dir.y) < .8 ? SNOW : null);
    if (!dep) return;
    const k = dep > 3 ? 2 : 2 + (r() < .35);
    for (let i = 0; i < k; i++) {
      const a2 = r() * PI * 2, sp = .35 + r() * .5, nd = dir.clone().multiplyScalar(1).add(V(cos(a2) * sp, .12, sin(a2) * sp)).normalize();
      grow(e.clone().addScaledVector(dir, -len * .1 * i), nd, len * (.62 + r() * .22), r2 * (i ? .8 : 1), dep - 1);
    }
  };
  grow(V(0, -.6, 0), V(r() * .1, 1, r() * .1).normalize(), h * .36, h * .027, depth);
  return b.geo();
}
function snag() { const b = new Build(); b.limb(V(0, -.5, 0), V(.3, 4.6, 0), .28, .16, 6, BARK2); b.limb(V(.3, 4.6, 0), V(.1, 5.6, .1), .16, .02, 4, BARK); b.limb(V(.2, 3.2, 0), V(1.4, 4, .3), .07, .02, 3, BARK, SNOW); b.limb(V(.2, 2.4, 0), V(-.9, 3, -.4), .06, .02, 3, BARK, SNOW); return b.geo(); }
function rock(s) { return new Build().blob(V(0, .25, 0), 1.2, .8, 1, ROCK, .55, 1, SNOW, s).geo(); }
function shrub(seed) {
  const r = rng(seed), b = new Build(), g = ['#2b4238', '#365046', '#223530'].map(C);
  for (let i = 0; i < 34; i++) {
    const a = r() * PI * 2, R = .25 + r() * .75, y = .35 + r() * .85 * (1.2 - R * .6), o = V(cos(a) * R, y, sin(a) * R), out = V(cos(a) * .42, -.22, sin(a) * .42), s = V(-sin(a) * .1, 0, cos(a) * .1), k = r() < .35 ? SNOW : g[floor(r() * 3)];
    b.tri(o.clone().add(s), o.clone().sub(s), o.clone().add(out), k);
  }
  for (let i = 0; i < 5; i++) { const a = i * 1.3; b.limb(V(0, -.1, 0), V(cos(a) * .6, .85, sin(a) * .6), .03, .015, 3, BARK); }
  return b.geo();
}
export const stickGeo = () => { const b = new Build(); b.limb(V(-.55, .07, 0), V(.5, .12, .1), .045, .03, 5, C('#4a3426'), C('#7b5b43')); b.limb(V(-.4, .06, .16), V(.55, .1, -.1), .04, .025, 5, C('#573d2c'), C('#80604a')); b.limb(V(.05, .1, .05), V(.4, .3, .3), .025, .012, 4, C('#4a3426')); return b.geo(); };
export const deadfallGeo = () => { const b = new Build(); b.limb(V(-2.2, .15, 0), V(1.9, .5, .2), .27, .17, 8, C('#4d3829'), SNOW); b.limb(V(.4, .4, .1), V(1, 1.3, .8), .08, .03, 4, C('#4d3829'), SNOW); b.limb(V(1.1, .45, .1), V(1.8, 1.2, -.5), .07, .02, 4, C('#4d3829'), SNOW); b.limb(V(-.6, .3, 0), V(-.8, 1, -.7), .07, .02, 4, C('#4d3829')); return b.geo(); };
export const packGeo = () => { const b = new Build(); b.blob(V(0, .32, 0), .34, .42, .24, C('#a8472c'), .15, 1, SNOW, 3); b.limb(V(-.34, .72, .05), V(.34, .72, .05), .11, .11, 7, C('#3f6b6d'), SNOW); b.box(0, .25, .24, .34, .24, .1, C('#7d3523')); return b.geo(); };

/* ---------- Shelters ---------- */
export function signTexture(title, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d'), r = rng(title.length * 31);
  g.fillStyle = '#5b3d29'; g.fillRect(0, 0, 512, 192);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r() < .5 ? '30,16,8' : '140,100,66'},${.08 + r() * .16})`; g.lineWidth = 1 + r() * 4; g.beginPath(); const y = r() * 192; g.moveTo(0, y); g.bezierCurveTo(170, y + r() * 14 - 7, 340, y + r() * 14 - 7, 512, y); g.stroke(); }
  g.fillStyle = '#f0e3bd'; g.textAlign = 'center'; let s = 66; do { g.font = `700 ${s}px "National Park", Overpass, "Trebuchet MS", sans-serif`; s -= 2; } while (g.measureText(title).width > 460);
  g.fillText(title, 256, 92); g.font = '600 38px "National Park", Overpass, "Trebuchet MS", sans-serif'; g.fillText(sub, 256, 150);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signMesh(title, sub, mat) {
  const g = new THREE.Group(), b = new Build().limb(V(-.75, -.4, -.06), V(-.75, 1.75, -.06), .07, .06, 6, BARK2).limb(V(.75, -.4, -.06), V(.75, 1.75, -.06), .07, .06, 6, BARK2).box(0, 1.72, 0, 1.75, .06, .16, SNOW);
  const post = new THREE.Mesh(b.geo(), mat); post.castShadow = true;
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.65, .62, .06), (t => new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .22 }))(signTexture(title, sub))); m.position.y = 1.36; g.add(post, m); return g;
}
function shelterMesh(s, mat) {
  const b = new Build(), log = (a, c, r = .15) => b.limb(a, c, r, r * .92, 7, WOOD, null), g = new THREE.Group();
  // local space: open side faces -x (towards fire), back wall at +x
  for (let i = 0; i < 9; i++) { const y = .55 + i * .27; if (y < 2.1) log(V(2.1, y, -2.9), V(2.1, y, 2.9)); const xe = y < 2.0 ? -1.9 : lerp(2.1, -1.9, (y - 1.9) / 1.4); for (const z of [-2.75, 2.75]) if (y < 1.9) log(V(xe, y, z), V(2.3, y, z)); else log(V(-1.9, y, z), V(lerp(2.2, -1.7, (y - 1.9) / 1.15), y, z)); }
  b.box(.1, .42, 0, 4.1, .14, 5.5, WOOD2); b.box(1.25, .9, 0, 1.6, .1, 5.3, WOOD2);
  for (const z of [-2.75, 2.75, 0]) { b.limb(V(-1.95, -.6, z), V(-1.95, 3.05, z), .13, .12, 7, BARK2); b.limb(V(2.1, -.6, z), V(2.1, .6, z), .14, .14, 7, BARK2); }
  log(V(-1.95, 3.05, -3.1), V(-1.95, 3.05, 3.1), .14); log(V(2.1, 2.05, -3.1), V(2.1, 2.05, 3.1), .13);
  const A = V(-2.9, 3.4, -3.3), B = V(-2.9, 3.4, 3.3), D = V(2.8, 1.9, -3.3), E = V(2.8, 1.9, 3.3), up = V(0, .32, 0), dn = v => v.clone(), hi = v => v.clone().add(up);
  b.tri(dn(A), dn(D), dn(B), WOOD); b.tri(dn(B), dn(D), dn(E), WOOD);
  b.tri(hi(A), hi(B), hi(D), SNOW); b.tri(hi(B), hi(E), hi(D), SNOW);
  for (const [p, q] of [[A, B], [B, E], [E, D], [D, A]]) { b.tri(dn(p), dn(q), hi(p), SNOWB, SNOWB, SNOW); b.tri(dn(q), hi(q), hi(p), SNOWB, SNOW, SNOW); }
  // bedroll and register box
  b.limb(V(1.2, 1.1, -1.9), V(1.2, 1.1, -.9), .17, .17, 8, C('#3f6b6d')); b.box(1.85, 1.5, 1.5, .3, .34, .5, C('#8e9aa0'));
  // seat log by the fire + ring
  b.limb(V(-3.55, .24, -1.3), V(-3.55, .24, 1.3), .23, .21, 8, BARK2, C('#8a7a6c'));
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; b.blob(V(-5.2 + cos(a) * .72, .1, sin(a) * .72), .2, .17, .2, ROCK, .4, 0, null, i); }
  if (s.i === 4) { // fire lookout tower
    const T = (x, y, z) => V(x + 4.6, y, z - 8);
    for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) b.limb(T(x, -1, z), T(x * .8, 11, z * .8), .17, .14, 6, BARK2);
    for (let k = 0; k < 4; k++) { const y = k * 2.7, q = 1.8 - k * .1; b.limb(T(-q, y, -q), T(q, y + 2.7, -q), .07, .07, 4, BARK2); b.limb(T(-q, y + 2.7, q), T(q, y, q), .07, .07, 4, BARK2); b.limb(T(-q, y, q), T(-q, y + 2.7, -q), .07, .07, 4, BARK2); b.limb(T(q, y + 2.7, q), T(q, y, -q), .07, .07, 4, BARK2); }
    b.box(4.6, 11.1, -8, 4.6, .2, 4.6, WOOD2, SNOW); b.box(4.6, 12.3, -8, 3.4, 2.3, 3.4, WOOD); b.box(4.6, 12.5, -8, 3.5, .8, 3.5, C('#e2a55e'));
    const p = T(0, 15.2, 0), q = [[-2.4, -2.4], [2.4, -2.4], [2.4, 2.4], [-2.4, 2.4]].map(([x, z]) => T(x, 13.4, z)); q.forEach((v, i) => b.tri(p, q[(i + 1) % 4], v, SNOW));
  }
  const m = new THREE.Mesh(b.geo(), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  g.position.set(s.x, s.y, s.z); if (s.side < 0) g.rotation.y = PI;
  const sg = signMesh(s.name + (s.i < 4 ? ' Shelter' : ''), s.i < 4 ? `Next shelter ${((STOPS[s.i + 2] - s.d) / 100).toFixed(1)} mi` : 'End of the closed section', mat);
  const p = trailPos(s.d - 6, s.side * 3.6); sg.position.set(p.x, height(p.x, p.z), p.z); sg.rotation.y = -s.side * .25;
  const w = new THREE.Group(); w.add(g, sg); return w;
}

/* ---------- Painted textures ---------- */
function strokes(size, bg, cols, n, len, seed) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), r = rng(seed); g.fillStyle = bg; g.fillRect(0, 0, size, size); g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, a = (r() - .5) * .9, l = len * (.4 + r()), q = cos(a) * l, w = sin(a) * l; g.strokeStyle = cols[floor(r() * cols.length)]; g.lineWidth = 2 + r() * 9;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { if (x + ox < -90 || x + ox > size + 90 || y + oy < -90 || y + oy > size + 90) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + q / 2, y + oy + w / 2 + 6, x + ox + q, y + oy + w); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function puffTexture() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), k = g.createRadialGradient(32, 32, 2, 32, 32, 31); k.addColorStop(0, 'rgba(255,255,255,.9)'); k.addColorStop(.5, 'rgba(255,255,255,.35)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

/* ---------- Sky presets: day, dusk, storm night, dawn ---------- */
const P = (top, mid, fog, sun, sunI, sky, gnd, amb, dens, ridge) => ({ top: C(top), mid: C(mid), fog: C(fog), sun: C(sun), sunI, sky: C(sky), gnd: C(gnd), amb, dens, ridge: C(ridge) });
export const SKIES = {
  day: P('#5f8fae', '#b9ced6', '#d8dcd6', '#ffe2b4', 3.1, '#93b7d6', '#8c98a8', 1.55, .0085, '#6f90a8'),
  grey: P('#7c93a3', '#a9b9c2', '#c0cbd0', '#dbe2e6', 1.7, '#9fb8ca', '#8390a0', 1.9, .012, '#7f95a5'),
  dusk: P('#2f4668', '#a86f70', '#d08f6a', '#ff9a55', 2.6, '#6a7fae', '#5a5170', 1.15, .012, '#5b5476'),
  night: P('#0a1524', '#16283a', '#203648', '#86a9d6', .75, '#3d5d82', '#1c2a3c', 1.45, .024, '#16283a'),
  dawn: P('#4a78a6', '#e8a98c', '#f3c9a0', '#ffc98a', 3.3, '#9ab4dc', '#927f90', 1.5, .006, '#7a7fa3'),
};
export function mixSky(a, b, t, o) { for (const k in a) { if (a[k].isColor) (o[k] ||= C('#000')).copy(a[k]).lerp(b[k], t); else o[k] = lerp(a[k], b[k], t); } return o; }

const NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}`;

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2('#ccd', .01);
    this.camera = new THREE.PerspectiveCamera(68, 1, .05, 1600); this.camera.rotation.order = 'YXZ'; this.scene.add(this.camera);
    this.time = { value: 0 }; this.wind = { value: .2 }; this.sky = {}; this.quality = 2;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); this.sun = new THREE.DirectionalLight('#fff', 1); const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(1536, 1536);
    Object.assign(s.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 260 }); s.shadow.bias = -.0006; s.shadow.normalBias = .05; this.scene.add(this.hemi, s, s.target);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.treeMat.onBeforeCompile = sh => { sh.uniforms.uT = this.time; sh.uniforms.uW = this.wind; sh.vertexShader = 'uniform float uT,uW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.4,bd=position.y*position.y*.004*uW;transformed.x+=(sin(uT*1.7+ph)+.6)*bd;transformed.z+=cos(uT*1.3+ph)*bd*.6;
      #endif`); };
    this.snowMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: strokes(512, '#e9eff3', ['rgba(255,255,255,.5)', 'rgba(196,214,228,.4)', 'rgba(222,232,240,.6)', 'rgba(176,199,219,.28)', 'rgba(255,250,242,.4)'], 900, 80, 5) });
    this.geos = [spruce(1, 9), spruce(2, 12), spruce(3, 7), hardwood(4, 11), hardwood(9, 9), snag(), rock(1), rock(5), shrub(3)];
    this.farGeos = [spruce(1, 9, 4, 4), spruce(2, 12, 4, 4), spruce(3, 7, 4, 4), hardwood(4, 11, 3), hardwood(9, 9, 3), this.geos[5], this.geos[6], this.geos[7], null];
    this.trunkR = [.42, .5, .36, .36, .32, .32, 1, 1, 0];
    this.slabs = new Map(); this.colliders = new Map();
    this.blazeGeo = new THREE.PlaneGeometry(.17, .5); this.blazeMat = new THREE.MeshLambertMaterial({ color: '#fff', emissive: '#d5dde0', emissiveIntensity: .6 });
    for (const s of SHELTERS) this.scene.add(shelterMesh(s, this.mat));
    const th = signMesh('Cold Blaze Trail', 'Closed for winter', this.mat), tp = trailPos(9, 3.4); th.position.set(tp.x, height(tp.x, tp.z), tp.z); th.rotation.y = -.35; this.scene.add(th);
    this.buildSky(); this.buildSnow(); this.buildPrints(); this.buildPost();
  }
  buildSky() {
    const u = this.skyU = { top: { value: C('#fff') }, mid: { value: C('#fff') }, fogc: { value: C('#fff') }, sunc: { value: C('#fff') }, sund: { value: V(0, 1, 0) }, t: this.time, wall: { value: 0 }, stars: { value: 0 }, cloud: { value: .4 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: NOISE + `varying vec3 d;uniform vec3 top,mid,fogc,sunc,sund;uniform float t,wall,stars,cloud;
      void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(fogc,mid,smoothstep(.02,.2,y));c=mix(c,top,smoothstep(.12,.62,y));
      float s=max(dot(n,sund),0.);c+=sunc*(pow(s,340.)*2.2+pow(s,14.)*.22)*(1.-wall*.8);
      vec2 q=n.xz/(max(y,0.)+.16);float f=fbm(q*1.25+t*.006),g=fbm(q*2.7-t*.01+f*2.);float k=smoothstep(.62-cloud*.35,.92-cloud*.3,f*.7+g*.45)*smoothstep(.02,.22,y);
      c=mix(c,mix(mid,sunc,.35)*1.08,k*.55);c=mix(c,top*.75,k*smoothstep(.5,.8,g)*.45);
      vec2 sp=floor(n.xz/(y+.35)*190.);float st=step(.9965,h2(sp))*stars*smoothstep(.12,.4,y)*(1.-k);c+=st*vec3(.8,.9,1.);
      // the front: a dark wall rising in the south
      float b=smoothstep(-.35,.95,n.z)*wall;float edge=.18+wall*.7+.16*fbm(vec2(atan(n.x,n.z)*3.,y*4.-t*.02));c=mix(c,mix(vec3(.10,.15,.20),fogc*.45,.35),b*(1.-smoothstep(edge-.25,edge,y))*.92);
      gl_FragColor=vec4(c,1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), m); this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.scene.add(this.dome);
    this.ridges = new THREE.Group(); this.ridgeU = [];
    for (let l = 0; l < 4; l++) {
      const R = 900 - l * 130, n = 180, p = [], k = [], ix = [];
      for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, q = i % n, w = q / n * 24, blend = smooth(.9, 1, q / n), f = s => lerp(noise(w * s, l * 9), noise((w - 24) * s, l * 9), blend); const h = (150 - l * 27) * (.62 + .5 * f(.45) + .2 * f(1.3) + .05 * f(5)); p.push(cos(a) * R, -120, sin(a) * R, cos(a) * R, h, sin(a) * R); k.push(0, 1); if (i < n) { const o = i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix);
      const u = { a: { value: C('#fff') }, b: { value: C('#fff') }, o: { value: 1 } }; this.ridgeU.push(u);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, depthTest: false, uniforms: u, vertexShader: 'attribute float k;varying float v;varying vec3 w;void main(){v=k;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: NOISE + 'varying float v;varying vec3 w;uniform vec3 a,b;uniform float o;void main(){float s=vn(vec2(atan(w.x,w.z)*90.,w.y*.05))*.12;gl_FragColor=vec4(mix(b,a*(1.+s),smoothstep(.45,.98,v)*o),1.);}' }));
      m.renderOrder = -9 + l; m.frustumCulled = false; this.ridges.add(m);
    }
    this.scene.add(this.ridges);
  }
  buildSnow() {
    const n = 9000, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = random() * 40; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const u = this.snowU = { t: this.time, off: { value: V(0, 0, 0) }, cam: { value: V(0, 0, 0) }, amt: { value: .3 }, streak: { value: 0 }, col: { value: C('#fff') }, px: { value: 600 }, id: { value: n }, vis: { value: 1 } };
    this.flakes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: u,
      vertexShader: `uniform vec3 off,cam;uniform float px,amt,id,t,streak;varying float a;void main(){vec3 q=mod(position+off-cam,40.)-20.;q.x+=sin(t*1.3+position.z)*.3;vec4 m=viewMatrix*vec4(q+cam,1.);float on=step(float(gl_VertexID)/id,amt);a=on*(1.-smoothstep(9.,18.,length(q)))*smoothstep(.4,1.6,-m.z);gl_PointSize=on*clamp(px*(.035+.035*fract(position.x*7.))*(1.+streak*1.6)/max(-m.z,.3),2.5+streak*5.,34.);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `uniform vec3 col;uniform float streak,vis;varying float a;void main(){vec2 p=gl_PointCoord-.5;float c=.92,s=.38;p=mat2(c,-s,s,c)*p;p.y*=1.+streak*2.6;float d=length(p);if(d>.5||a<.01)discard;gl_FragColor=vec4(pow(col,vec3(.4545)),a*vis*(1.-smoothstep(.18,.5,d))*.7);}` }));
    this.flakes.frustumCulled = false; this.snowScene = new THREE.Scene(); this.snowScene.add(this.flakes); // drawn after the brush filter, which would paint small flakes away
  }
  buildPrints() {
    const g = new THREE.CircleGeometry(.5, 9); g.rotateX(-PI / 2); this.prints = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#5f7f9f', transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 420);
    this.prints.frustumCulled = false; this.printI = 0; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 420; i++) this.prints.setMatrixAt(i, z); this.scene.add(this.prints); this._o = new THREE.Object3D();
  }
  print(x, z, yaw, w = .17, l = .36) { const o = this._o, e = .3, y = height(x, z); o.position.set(x, y + .035, z); o.rotation.set(Math.atan2(height(x, z + e) - height(x, z - e), 2 * e) * -1, 0, Math.atan2(height(x + e, z) - height(x - e, z), 2 * e)); o.rotateY(yaw); o.scale.set(w, 1, l); o.updateMatrix(); this.prints.setMatrixAt(this.printI++ % 420, o.matrix); this.prints.instanceMatrix.needsUpdate = true; }

  /* ----- terrain and forest slabs of 40 m of trail ----- */
  makeSlab(k) {
    const d0 = k * 40, us = [], rows = 20; for (let u = -120; u < -30; u += 5) us.push(u); for (let u = -30; u < 30; u += 2) us.push(u); for (let u = 30; u <= 120; u += 5) us.push(u);
    const W = us.length, p = [], nn = [], cc = [], uv = [], ix = [], col = new THREE.Color(), e = .7, rockc = C('#7f8a94'), pack = C('#c3d0da');
    for (let r = 0; r <= rows; r++) for (let i = 0; i < W; i++) {
      const d = d0 + r * 2, x = cx(d) + us[i], z = -d, h = height(x, z), hx = height(x + e, z) - height(x - e, z), hz = height(x, z + e) - height(x, z - e), n = V(-hx, 2 * e, -hz).normalize();
      p.push(x, h, z); nn.push(n.x, n.y, n.z); uv.push(x / 9, z / 9); col.set('#ffffff').lerp(rockc, smooth(.84, .68, n.y) * .85).multiplyScalar(.93 + .07 * noise(x * .08, z * .08)); col.lerp(pack, (1 - smooth(.7, 2.4, abs(us[i]))) * .75); cc.push(col.r, col.g, col.b);
      if (r < rows && i < W - 1) { const o = r * W + i; ix.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const G = new THREE.Group(), m = new THREE.Mesh(g, this.snowMat); m.receiveShadow = true; G.add(m);
    const r = rng(k * 7919 + 13), tiles = [0, 1, 2].map(() => this.geos.map(() => [])), cols = [], o = new THREE.Object3D();
    const free = (x, z, q) => SHELTERS.every(s => hypot(x - s.x, z - s.z) > q && hypot(x - s.fx, z - s.fz) > q - 1);
    const put = (t, x, z, s, ry, sink = 0) => { o.position.set(x, height(x, z) - sink, z); o.rotation.set((r() - .5) * .07, ry, (r() - .5) * .07); o.scale.set(s, s * (.9 + r() * .25), s); o.updateMatrix(); const lu = x - cx(-z); tiles[lu < -40 ? 0 : lu > 40 ? 2 : 1][t].push(o.matrix.clone()); if (this.trunkR[t]) cols.push({ x, z, r: this.trunkR[t] * s, t, s }); };
    const wood = noise(k * .37, 3) * .5 + .5; // balance of spruce to bare hardwood shifts along the trail
    for (let i = 0; i < 235; i++) {
      const u = (r() * 2 - 1) * 118, d = d0 + r() * 40, x = cx(d) + u, z = -d, a = abs(u); if (a < 4 || !free(x, z, 12.5)) continue;
      const clump = noise(x * .05 + 40, z * .05); if (clump < -.35 && a < 60) continue;
      const q = r(); let t = q < .28 + wood * .45 ? floor(r() * 3) : q < .93 ? 3 + floor(r() * 2) : 5; if (a < 7 && t < 3 && r() < .6) t = 2;
      put(t, x, z, .75 + r() * .65, r() * 6.3);
    }
    for (let i = 0; i < 13; i++) { const u = (r() * 2 - 1) * 70, d = d0 + r() * 40, x = cx(d) + u, z = -d; if (abs(u) > 4.5 && free(x, z, 10)) put(6 + floor(r() * 2), x, z, .5 + r() * 1.3, r() * 6.3, .15); }
    for (let i = 0; i < 26; i++) { const u = (r() * 2 - 1) * 45, d = d0 + r() * 40, x = cx(d) + u, z = -d; if (abs(u) > 3.2 && free(x, z, 9)) put(8, x, z, .8 + r() * 1.1, r() * 6.3, .1); }
    // white blazes on hardwoods close to the trail
    const B = []; for (let i = 0; i < 2; i++) { const d = d0 + 6 + i * 20, sd = (k + i) % 2 ? 1 : -1, x = cx(d) + sd * 3.7, z = -d; if (!free(x, z, 9) || d < 0) continue; put(3, x, z, 1.05, r() * 6); for (const f of [1, -1]) { o.position.set(x - sd * .03, height(x, z) + 1.75, z + f * .345); o.rotation.set(0, f > 0 ? 0 : PI, 0); o.scale.set(1, 1, 1); o.updateMatrix(); B.push(o.matrix.clone()); } }
    const inst = (geo, mat, list, sh) => { if (!list.length) return; const q = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((mm, i) => q.setMatrixAt(i, mm)); q.castShadow = sh; q.receiveShadow = sh; q.computeBoundingSphere(); G.add(q); return q; };
    // the middle strip has a detailed and a simple set; stream() shows one by distance. The hillsides are always simple.
    G.userData = { near: [], far: [] };
    tiles.forEach((L, k) => L.forEach((list, i) => { if (k === 1) { const n = inst(this.geos[i], this.treeMat, list, i !== 8); if (n) G.userData.near.push(n); } const f = this.farGeos[i] && inst(this.farGeos[i], this.treeMat, list, false); if (f && k === 1) G.userData.far.push(f); }));
    inst(this.blazeGeo, this.blazeMat, B, false);
    this.scene.add(G); this.slabs.set(k, G); this.colliders.set(k, cols);
  }
  stream(d, budget = 1) {
    const k = floor(d / 40), R = 4; for (const [i, g] of this.slabs) if (abs(i - k) > R + 1) { this.scene.remove(g); g.children.forEach(m => { if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }); this.slabs.delete(i); this.colliders.delete(i); }
    for (const [i, g] of this.slabs) { const near = abs((i + .5) * 40 - d) < 72; if (g.userData.lod !== near) { g.userData.lod = near; g.userData.near.forEach(m => m.visible = near); g.userData.far.forEach(m => m.visible = !near); } }
    for (let q = 0; q <= R; q++) for (const i of q ? [k + q, k - q] : [k]) if (!this.slabs.has(i)) { this.makeSlab(i); this.slabs.get(i).userData.far.forEach(m => m.visible = false); if (!--budget) return; }
  }
  near(x, z) { const k = floor(-z / 40), o = []; for (let i = k - 1; i <= k + 1; i++) { const c = this.colliders.get(i); if (c) for (const t of c) if (abs(t.x - x) < 9 && abs(t.z - z) < 9) o.push(t); } return o; }
  collide(p, rad = .35) {
    for (const t of this.near(p.x, p.z)) { const dx = p.x - t.x, dz = p.z - t.z, q = hypot(dx, dz), m = rad + t.r; if (q < m && q > .001) { p.x = t.x + dx / q * m; p.z = t.z + dz / q * m; } }
    for (const s of SHELTERS) if (abs(p.x - s.x) < 6 && abs(p.z - s.z) < 6) { // lean-to walls: back and two sides
      let lx = (p.x - s.x) * s.side, lz = p.z - s.z; const T = rad + .16;
      if (lx > -1.9 && lx < 2.4) for (const w of [-2.75, 2.75]) if (abs(lz - w) < T) lz = w + (lz > w ? T : -T);
      if (abs(lz) < 2.9 && lx > .35 && lx < 2.1) lx = .35; else if (abs(lz) < 2.9 && lx >= 2.1 && lx < 2.1 + T) lx = 2.1 + T;
      p.x = s.x + lx * s.side; p.z = s.z + lz;
    }
  }
  floorY(x, z) { for (const s of SHELTERS) { const lx = (x - s.x) * s.side, lz = z - s.z; if (lx > -2.1 && lx < 2.2 && abs(lz) < 2.75) return s.y + .49; } return height(x, z); }
  underRoof(x, z) { return SHELTERS.some(s => { const lx = (x - s.x) * s.side; return lx > -2.9 && lx < 2.3 && abs(z - s.z) < 2.9; }); }

  /* ----- painterly post pass: Kuwahara brush filter, cold grade, frost and dread ----- */
  buildPost() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.ldr = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', full = m => { const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
    this.toneScene = full(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tex: { value: this.rt.texture } }, vertexShader: vs, fragmentShader: 'varying vec2 v;uniform sampler2D tex;void main(){vec3 c=max(texture2D(tex,v).rgb,0.);c=c/(1.+max(max(c.r,c.g),c.b)*.22)*1.12;gl_FragColor=vec4(pow(c,vec3(.4545)),1.);}' }));
    const u = this.postU = { tex: { value: this.ldr.texture }, px: { value: new THREE.Vector2() }, t: this.time, cold: { value: 0 }, stress: { value: 0 }, beat: { value: 0 }, hurt: { value: 0 }, fade: { value: 0 }, warm: { value: 0 } };
    this.postMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: vs,
      fragmentShader: NOISE + `varying vec2 v;uniform sampler2D tex;uniform vec2 px;uniform float t,cold,stress,beat,hurt,fade,warm;
      void main(){vec2 c0=v-.5;float r2=dot(c0,c0);vec2 p=v+c0*r2*stress*.10*(.6+.4*beat);p+=vec2(sin(v.y*9.+t*1.3),cos(v.x*8.+t))*.0022*smoothstep(.6,1.,stress);
      vec3 best=vec3(0.);float bv=1e9;
      for(int q=0;q<4;q++){vec2 sg=vec2(q==0||q==2?-1.:1.,q<2?-1.:1.)*px; // each tap sits between texels, so four taps cover a 4x4 patch
        vec3 a=texture2D(tex,p+sg*.5).rgb,b=texture2D(tex,p+sg*vec2(2.5,.5)).rgb,d=texture2D(tex,p+sg*vec2(.5,2.5)).rgb,e=texture2D(tex,p+sg*2.5).rgb,m=(a+b+d+e)*.25;
        a-=m;b-=m;d-=m;e-=m;float k=dot(a,a)+dot(b,b)+dot(d,d)+dot(e,e);if(k<bv){bv=k;best=m;}}
      vec3 c=best;float l=dot(c,vec3(.3,.59,.11));
      c=mix(vec3(l),c,1.14-stress*.5);c=mix(c,c*vec3(.90,.99,1.10)+vec3(.0,.008,.022),1.-l);c=mix(c,smoothstep(0.,1.,c),.35);
      float cv=vn(v/px*.35)*.5+vn(v/px*.11+9.)*.5;c*=.965+.07*cv;
      float fr=fbm(v*7.+3.)*.55+fbm(v*23.)*.3;float ed=smoothstep(.16,.52,r2+fr*.17)*cold;c=mix(c,vec3(.80,.90,.97),ed*smoothstep(.25,.6,fr+ed*.3)*.8);
      c*=1.-smoothstep(.12,.62,r2)*(.38+stress*.55+beat*stress*.3);c=mix(c,vec3(.32,.03,.03),hurt*smoothstep(.02,.4,r2)*.85);c+=vec3(.05,.02,-.01)*warm*(1.-r2);
      gl_FragColor=vec4(c*(1.-fade),1.);}` });
    this.postScene = full(this.postMat); this.postCam = new THREE.Camera();
  }
  setQuality(q) { this.quality = q; this.renderer.shadowMap.autoUpdate = false; this.sun.castShadow = q > 0; this.shadowEvery = q > 1 ? 3 : 6; this.shadowN = 0; this.resize(); }
  resize(w = innerWidth, h = innerHeight) {
    const cap = [600, 760, 940][this.quality], pr = min(devicePixelRatio || 1, cap / h, cap * 1.8 / w) * (this.scale ?? 1); this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); const W = max(1, floor(w * pr)), H = max(1, floor(h * pr)); this.rt.setSize(W, H); this.ldr.setSize(W, H); this.res = `${W}×${H}`; this.postU.px.value.set(1 / W, 1 / H).multiplyScalar(max(1, H / 900)); this.snowU.px.value = H;
    this.camera.aspect = w / h; this.camera.fov = w < h ? 78 : 68; this.camera.updateProjectionMatrix();
  }
  applySky(s, storm, dt, wall, stars, focus) {
    this.sky = s; const f = this.scene.fog; f.color.copy(s.fog); f.density = s.dens + storm * .016; this.hemi.color.copy(s.sky); this.hemi.groundColor.copy(s.gnd); this.hemi.intensity = s.amb; this.sun.color.copy(s.sun); this.sun.intensity = s.sunI * (1 - storm * .55);
    const dir = V(-.62, .42, -.55).normalize(); this.sun.target.position.set(Math.round(focus.x / 4) * 4, focus.y, Math.round(focus.z / 4) * 4); this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 120);
    const u = this.skyU; u.top.value.copy(s.top); u.mid.value.copy(s.mid); u.fogc.value.copy(s.fog); u.sunc.value.copy(s.sun).multiplyScalar(min(1, s.sunI / 2)); u.sund.value.copy(dir); u.wall.value = wall; u.stars.value = stars; u.cloud.value = .35 + storm * .6; u.mid.value.lerp(s.fog, storm * .6); u.top.value.lerp(s.fog, storm * .45);
    this.ridgeU.forEach((r, l) => { r.a.value.copy(s.fog).lerp(s.ridge, .32 + l * .2); r.b.value.copy(s.fog); r.o.value = clamp(1 - storm * 1.3); });
    this.wind.value = .25 + storm * 1.6; this.time.value += dt; const w = this.snowU; w.off.value.x -= dt * (.8 + storm * 11); w.off.value.y -= dt * (1.1 + storm * 3.2); w.off.value.z -= dt * (.3 + storm * 5); w.amt.value = .10 + storm * .9; w.streak.value = storm; w.col.value.copy(s.fog).lerp(C('#ffffff'), .7);
  }
  render() {
    const c = this.camera, w = c.getWorldPosition(this.snowU.cam.value); this.dome.position.copy(w); this.ridges.position.set(w.x, w.y - 25, w.z);
    if (this.sun.castShadow && this.shadowN++ % this.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setRenderTarget(this.rt); this.renderer.render(this.scene, c); this.renderer.setRenderTarget(this.ldr); this.renderer.render(this.toneScene, this.postCam); this.renderer.setRenderTarget(null); this.renderer.render(this.postScene, this.postCam);
    this.snowU.vis.value = (1 - this.postU.fade.value) * (this.underRoof(w.x, w.z) ? .35 : 1); this.renderer.autoClear = false; this.renderer.render(this.snowScene, c); this.renderer.autoClear = true;
  }
}

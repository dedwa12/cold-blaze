// The five things on the trail: how they look, how they move, what they want.
import * as THREE from './three.module.min.js';
import { Build, V, C, height, clamp, lerp, trailPos, stickGeo } from './world.js';
const { sin, cos, PI, hypot, atan2, random, max, min, abs, sign } = Math;

export const KINDS = {
  notdeer: { name: 'Not-Deer', leg: 0, seen: 'It has the shape of a deer the way a coat on a chair has the shape of a person. The eyes face forward.', tip: 'It only comes closer when you look away. Hold it in your headlamp and it will lose interest. Do not shout at it.' },
  tailypo: { name: 'Tailypo', leg: 1, seen: 'Cat-sized, tufted ears, a tail longer than it has any right to. It wants something back, and it will take firewood until it gets it.', tip: 'It robs your pack. Shine the headlamp on it or shout. Catch it running and it drops what it took.' },
  wampus: { name: 'Wampus Cat', leg: 2, seen: 'A panther with six legs. It walks a circle around you, and the circle gets smaller.', tip: 'Never run from it. Face it, and when it charges, shout or hold up a burning brand. It will not cross a good fire.' },
  mothman: { name: 'Mothman', leg: 3, seen: 'Nine feet of folded wing at the top of a spruce. Two red eyes and no head to put them in.', tip: 'Light draws it. Switch the headlamp off, look at the snow, keep walking. A roof will keep it off you.' },
  booger: { name: 'Wood Booger', leg: 4, seen: 'Three knocks, then a pause, then three closer. It is as wide as the trail.', tip: 'You cannot scare it. A burning brand slows it down. Only a tall fire stops it.' },
};
export const ORDER = Object.keys(KINDS);

const eyeMat = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2), fog: false });
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const mesh = b => { const m = new THREE.Mesh(b.geo(), mat); m.castShadow = true; return m; };
const pivot = (p, x, y, z, b) => { const g = new THREE.Group(); g.position.set(x, y, z); if (b) g.add(mesh(b)); p.add(g); return g; };
const eyes = (p, col, r, pts) => { const m = eyeMat(col), g = new THREE.SphereGeometry(r, 8, 6); return pts.map(q => { const e = new THREE.Mesh(g, m); e.position.set(...q); p.add(e); return e; }); };
// two-segment leg on a hip pivot, returns [hip, knee]
const leg = (p, x, y, z, a, b, r, col, back = 1) => { const h = pivot(p, x, y, z, new Build().limb(V(0, 0, 0), V(0, -a, .06 * back), r, r * .62, 6, col)), k = pivot(h, 0, -a, .06 * back, new Build().limb(V(0, 0, 0), V(0, -b, -.04 * back), r * .6, r * .4, 5, col).blob(V(0, -b, .02), r * .7, r * .5, r, col, 0, 0)); return [h, k]; };

const MODELS = {
  notdeer() {
    const g = new THREE.Group(), col = C('#6b5444'), dk = C('#43352d'), pale = C('#a9917b'), body = pivot(g, 0, 1.12, 0);
    body.add(mesh(new Build().blob(V(0, .05, 0), .27, .3, .72, col, .16, 2, null, 2).blob(V(0, .1, .5), .23, .29, .3, col, .1, 1).blob(V(0, .02, -.72), .14, .16, .12, pale)));
    const neck = pivot(body, 0, .15, .6, new Build().limb(V(0, -.1, -.05), V(0, .4, .24), .18, .12, 7, col).limb(V(0, .4, .24), V(0, .72, .28), .12, .09, 7, col));
    const head = pivot(neck, 0, .74, .3, new Build().blob(V(0, .03, .05), .115, .13, .17, col).limb(V(0, 0, .12), V(0, -.13, .46), .088, .045, 7, dk).limb(V(.1, .1, -.02), V(.36, .15, -.1), .055, .01, 4, col).limb(V(-.1, .1, -.02), V(-.34, .02, -.1), .055, .01, 4, col)
      .limb(V(.06, .13, 0), V(.2, .52, -.12), .024, .018, 4, pale).limb(V(.2, .52, -.12), V(.46, .8, .02), .018, .006, 4, pale).limb(V(.2, .52, -.12), V(.1, .92, -.06), .018, .006, 4, pale).limb(V(.3, .63, -.06), V(.26, .9, .16), .014, .005, 4, pale)
      .limb(V(-.06, .13, 0), V(-.14, .36, -.05), .024, .016, 4, pale).limb(V(-.14, .36, -.05), V(-.46, .44, .14), .016, .005, 4, pale).limb(V(-.14, .36, -.05), V(-.16, .7, .12), .016, .005, 4, pale));
    eyes(head, '#dfe6c0', .026, [[.052, .05, .2], [-.052, .05, .2]]);
    const L = [leg(body, .15, -.05, .45, .52, .56, .075, col), leg(body, -.15, -.05, .45, .52, .56, .075, col), leg(body, .16, 0, -.5, .56, .58, .095, col, -1), leg(body, -.16, 0, -.5, .56, .58, .095, col, -1)];
    return { g, h: 2.2, anim(t, v, c) {
      const up = c.rear = lerp(c.rear || 0, c.rearing ? 1 : 0, .05); body.rotation.x = -up * 1.25; body.position.y = 1.12 + up * .28; neck.rotation.x = up * 1.05 - .1 + sin(t * .4) * .02; head.rotation.z = up * .5 + (c.tilt || 0); head.rotation.x = up * .3;
      L.forEach(([h, k], i) => { const p = c.walk * 3.2 + (i % 3 ? PI : 0), s = min(1, v) * (1 - up * .6); h.rotation.x = sin(p) * .5 * s + (i > 1 ? up * 1.2 : up * .5); k.rotation.x = max(0, cos(p)) * .7 * s + (i < 2 ? up * .7 : 0); });
    } };
  },
  tailypo() {
    const g = new THREE.Group(), col = C('#2b2623'), rust = C('#5a3827'), body = pivot(g, 0, .3, 0, new Build().blob(V(0, .02, 0), .13, .14, .27, col, .2, 1).blob(V(0, .05, .16), .12, .13, .14, col, .2));
    const head = pivot(body, 0, .13, .3, new Build().blob(V(0, 0, 0), .115, .1, .11, col, .1).blob(V(0, -.03, .1), .05, .04, .06, rust).limb(V(.06, .06, 0), V(.12, .3, -.02), .045, .008, 4, col).limb(V(-.06, .06, 0), V(-.12, .3, -.02), .045, .008, 4, col)); eyes(head, '#ffb13d', .028, [[.05, .02, .09], [-.05, .02, .09]]);
    const T = []; let p = pivot(body, 0, .06, -.24); for (let i = 0; i < 9; i++) { p.add(mesh(new Build().limb(V(0, 0, 0), V(0, 0, -.17), .055 + (i > 5 ? .02 : 0), .05 + (i > 5 ? .01 : 0), 6, i > 6 ? rust : col))); T.push(p); if (i < 8) p = pivot(p, 0, 0, -.16); }
    const L = [[.08, .16], [-.08, .16], [.08, -.15], [-.08, -.15]].map(([x, z]) => leg(body, x, -.03, z, .14, .13, .035, col)); const loot = new THREE.Mesh(stickGeo(), mat); loot.scale.setScalar(.6); loot.position.set(0, -.02, .16); head.add(loot);
    return { g, h: .5, anim(t, v, c) { loot.visible = !!c.loot; T.forEach((q, i) => { q.rotation.x = i ? .13 + sin(t * 2 - i * .5) * .1 : .5; q.rotation.y = sin(t * 2.6 - i * .6) * .16; }); body.position.y = .3 + abs(sin(c.walk * 5)) * .09 * min(1, v); L.forEach(([h], i) => h.rotation.x = sin(c.walk * 6 + (i > 1 ? 2.2 : 0)) * .8 * min(1, v)); } };
  },
  wampus() {
    const g = new THREE.Group(), col = C('#262a33'), lt = C('#4b5260'), body = pivot(g, 0, .82, 0, new Build().blob(V(0, .02, .42), .27, .3, .48, col, .12, 2).blob(V(0, 0, -.45), .24, .26, .55, col, .12, 2).limb(V(0, .22, .75), V(0, .2, -.9), .08, .06, 6, lt));
    const head = pivot(body, 0, .16, .98, new Build().blob(V(0, 0, 0), .2, .18, .2, col, .1, 2).blob(V(0, -.07, .17), .11, .08, .11, lt, .05).limb(V(.12, .12, -.02), V(.17, .27, -.04), .07, .015, 5, col).limb(V(-.12, .12, -.02), V(-.17, .27, -.04), .07, .015, 5, col)); eyes(head, '#c8f25a', .032, [[.085, .04, .165], [-.085, .04, .165]]);
    const T = []; let p = pivot(body, 0, .08, -.95); for (let i = 0; i < 6; i++) { p.add(mesh(new Build().limb(V(0, 0, 0), V(0, 0, -.21), .055, .045, 6, col))); T.push(p); p = pivot(p, 0, 0, -.2); }
    const L = []; for (const z of [.62, -.02, -.72]) for (const x of [.19, -.19]) L.push(leg(body, x, -.08, z, .38, .37, .1, col));
    return { g, h: 1.1, anim(t, v, c) { const s = min(1, v); body.position.y = .82 - (c.low || 0) * .2 + sin(c.walk * 4) * .04 * s; T.forEach((q, i) => { q.rotation.x = i ? .14 : -.5; q.rotation.y = sin(t * 1.6 - i * .5) * .2; }); head.rotation.x = (c.low || 0) * .2; L.forEach(([h, k], i) => { const q = c.walk * 2.6 + (i >> 1) * 2.1 + (i % 2) * PI; h.rotation.x = sin(q) * .62 * s; k.rotation.x = max(0, cos(q)) * .8 * s; }); } };
  },
  mothman() {
    const g = new THREE.Group(), col = C('#23262c'), gr = C('#474b52'), body = pivot(g, 0, 1.5, 0, new Build().blob(V(0, .35, 0), .42, .82, .34, col, .22, 2, null, 4).blob(V(0, .95, .02), .46, .32, .32, gr, .28, 1)); eyes(body, '#ff2a1a', .1, [[.17, .98, .3], [-.17, .98, .3]]);
    for (const x of [.17, -.17]) leg(body, x, -.35, 0, .55, .55, .09, col);
    const W = [1, -1].map(s => { const w = pivot(body, s * .32, .9, -.12), o = V(0, 0, 0), P = [[.9, .75, -.1], [2.3, .55, -.2], [2.75, -.5, -.3], [2.0, -.75, -.2], [1.35, -1.15, -.15], [.75, -1.2, -.1], [0, -1.35, 0]].map(q => V(q[0] * s, q[1], q[2])), b = new Build(); for (let i = 0; i < P.length - 1; i++) b.tri(o, P[i], P[i + 1], i % 2 ? col : gr, col, col); for (const q of P.slice(0, 5)) b.limb(o, q, .05, .015, 4, col); w.add(mesh(b)); return [w, s]; });
    return { g, h: 3, anim(t, v, c) { const fly = c.fly = lerp(c.fly ?? 0, c.flying ? 1 : 0, .1); W.forEach(([w, s]) => { w.rotation.y = s * lerp(1.25, .1, fly); w.rotation.z = s * (fly * sin(t * 9) * .75 + (1 - fly) * -.15); }); body.rotation.x = fly * .75; body.position.y = 1.5 + sin(t * .8) * .03; } };
  },
  booger() {
    const g = new THREE.Group(), col = C('#3a2c24'), dk = C('#241b17'), hi = C('#5e493b'), fur = (b, o, sx, sy, sz, n) => { for (let i = 0; i < n; i++) { const a = random() * 6.28, y = random() * 2 - 1, q = Math.sqrt(1 - y * y), p = V(o.x + cos(a) * q * sx, o.y + y * sy, o.z + sin(a) * q * sz), out = V(cos(a) * q * .12, -.26, sin(a) * q * .12); b.tri(p.clone().add(V(.07, 0, .03)), p.clone().add(V(-.07, 0, -.03)), p.clone().add(out), random() < .3 ? hi : col, col, dk); } return b; };
    const b = new Build().blob(V(0, .45, .05), .64, .72, .44, col, .16, 2).blob(V(0, .95, .06), .78, .4, .44, col, .16, 2).blob(V(0, -.15, 0), .48, .42, .38, dk, .1, 1); fur(b, V(0, .5, .02), .72, .86, .5, 190);
    const body = pivot(g, 0, 1.42, 0, b), head = pivot(body, 0, 1.22, .34, fur(new Build().blob(V(0, .08, 0), .27, .34, .28, col, .1, 2).blob(V(0, -.06, .17), .17, .13, .14, hi, .08), V(0, .16, -.05), .27, .33, .28, 40)); eyes(head, '#ff9a2e', .033, [[.09, .09, .25], [-.09, .09, .25]]);
    const A = [1, -1].map(s => { const a = pivot(body, s * .72, .95, .08, fur(new Build().limb(V(0, 0, 0), V(s * .12, -.85, .02), .23, .17, 7, col), V(s * .06, -.4, 0), .2, .5, .2, 34)), e = pivot(a, s * .12, -.85, .02, fur(new Build().limb(V(0, 0, 0), V(0, -.8, .12), .17, .12, 7, col).blob(V(0, -.92, .15), .15, .2, .12, dk), V(0, -.4, .05), .16, .42, .16, 26)); return [a, e]; });
    const L = [1, -1].map(s => leg(body, s * .27, -.3, 0, .58, .54, .24, dk));
    return { g, h: 2.9, anim(t, v, c) { const s = min(1, v / 1.5), q = c.walk * 1.9; body.rotation.x = .2 + (c.throwT > 0 ? -.35 : 0); body.rotation.y = sin(q) * .16 * s; body.position.y = 1.42 + abs(cos(q)) * .07 * s; head.rotation.x = -.15; A.forEach(([a, e], i) => { a.rotation.x = sin(q + i * PI) * .6 * s + (i === 0 && c.throwT > 0 ? -2.5 : 0) + (c.warded ? -1.1 : 0); e.rotation.x = -.3; }); L.forEach(([h, k], i) => { h.rotation.x = sin(q + (i ? 0 : PI)) * .6 * s - .2; k.rotation.x = max(0, cos(q + (i ? 0 : PI))) * .8 * s + .2; }); } };
  },
};

/* env (built by main each frame): px,pz,yaw,leg,night,fire{lit,x,z,fuel,r},lamp,brand,run,shout,sheltered,scale
   hooks: hit(dmg,stress,cause), steal(), drop(x,z,n), say(sound,x,z), throwRock(from), dimFire() */
export class Cryptid {
  constructor(kind, x, z, scene, phantom = false) {
    Object.assign(this, { kind, x, z, scene, phantom, y: 0, yaw: 0, walk: 0, v: 0, state: 'stalk', t: 0, age: 0, beam: 0, watch: 0, seen: 0, ready: 0, trackT: 0, side: random() < .5 ? 1 : -1, throwT: 0 });
    this.m = MODELS[kind](); scene.add(this.m.g); if (kind === 'mothman') this.perch = 11; this.dead = false; this.y = height(x, z) + (this.perch || 0);
  }
  go(tx, tz, sp, dt, w) { const dx = tx - this.x, dz = tz - this.z, r = hypot(dx, dz) || 1, a = atan2(dx, dz); let q = a - this.yaw; q = atan2(sin(q), cos(q)); this.yaw += q * min(1, dt * 6); const s = min(sp * dt, r); this.x += dx / r * s; this.z += dz / r * s; this.v = sp; this.walk += s; if (w && this.kind !== 'mothman') w.collide(this, .3); }
  face(tx, tz, dt) { let q = atan2(tx - this.x, tz - this.z) - this.yaw; this.yaw += atan2(sin(q), cos(q)) * min(1, dt * 5); }
  flee(e, sp, dt, w) { const r = hypot(this.x - e.px, this.z - e.pz) || 1; this.go(this.x + (this.x - e.px) / r * 9 + this.side * 3, this.z + (this.z - e.pz) / r * 9, sp, dt, w); if (r > 52) this.dead = true; }
  leave() { if (this.state !== 'flee') { this.state = 'flee'; this.t = 0; } }
  update(dt, e, h, w) {
    this.age += dt; this.t += dt; this.v = 0; const dx = this.x - e.px, dz = this.z - e.pz, r = this.r = hypot(dx, dz), fw = [-sin(e.yaw), -cos(e.yaw)], dot = (dx * fw[0] + dz * fw[1]) / (r || 1);
    const see = this.look = dot > .72 && r < e.vis, beam = e.lamp && dot > .88 && r < 24, brand = e.brand && r < 9 && dot > .2, F = e.fire, fr = F.lit ? hypot(this.x - F.x, this.z - F.z) : 999, safe = F.lit && fr < F.r, pSafe = F.lit && hypot(e.px - F.x, e.pz - F.z) < F.r * .8;
    this.beam = beam ? this.beam + dt : max(0, this.beam - dt * .5); this.seen = see ? this.seen + dt : max(0, this.seen - dt * .3);
    if (this.phantom) { this.face(e.px, e.pz, dt); if (this.seen > .25 || this.age > 7) this.dead = true; }
    else this[this.kind](dt, e, h, w, { r, see, beam, brand, safe, pSafe, fr, F });
    // creatures without a taste for fire are pushed to the edge of its light
    if (this.kind !== 'mothman' && F.lit && !this.phantom && (this.kind !== 'booger' || F.fuel > 70)) { const q = hypot(this.x - F.x, this.z - F.z), R = F.r; if (q < R) { this.x = F.x + (this.x - F.x) / (q || 1) * R; this.z = F.z + (this.z - F.z) / (q || 1) * R; } }
    const gy = height(this.x, this.z); if (this.kind !== 'mothman') { this.y = lerp(this.y, gy, min(1, dt * 12)); this.trackT += this.v * dt; if (this.trackT > (this.kind === 'booger' ? 1.3 : .8) && this.v) { this.trackT = 0; const s = { booger: [.42, .8], wampus: [.2, .22], notdeer: [.1, .16], tailypo: [.07, .1] }[this.kind]; this.fs = -(this.fs || 1); w.print(this.x + cos(this.yaw) * .16 * this.fs, this.z - sin(this.yaw) * .16 * this.fs, this.yaw, ...s); if (this.kind === 'booger') h.say('stomp', this.x, this.z); } }
    const g = this.m.g; g.position.set(this.x, this.y, this.z); g.rotation.y = this.yaw; this.m.anim(this.age, this.v, this);
    if (this.age > 95 && this.state !== 'flee') this.leave();
  }
  notdeer(dt, e, h, w, c) {
    if (this.state === 'flee') { this.rearing = false; return this.flee(e, 7.5, dt, w); }
    this.face(e.px, e.pz, dt); this.rearing = c.r < 12; this.tilt = lerp(this.tilt || 0, this.seen > 1.5 ? .5 : 0, dt);
    if (this.beam > 2.1 / e.scale + e.leg * .15) { h.say('deer', this.x, this.z); return this.leave(); }
    const shy = e.leg === 0 && !e.night ? 17 : 0;
    if (!c.see && c.r > shy) { const s = (this.rearing ? 1.5 : 2.5) + e.leg * .3 + (e.night ? .5 : 0); this.go(e.px, e.pz, s, dt, w); if (random() < dt * .12) h.say('twig', this.x, this.z); }
    else if (shy && this.age > 26) this.leave();
    if (e.shout && c.r < 26 && !this.mim) { this.mim = 1; this.beam = 0; h.say('mimic', this.x, this.z); h.stress(8); }
    if (c.r < 1.9 && !c.pSafe) { h.hit(22, 24, 'The Not-Deer stood up beside you and you did not hear it.'); h.say('deer', this.x, this.z); this.leave(); }
    if (c.pSafe && this.age > 35) this.leave();
  }
  tailypo(dt, e, h, w, c) {
    const scare = this.beam > .55 || (c.brand && c.r < 5) || (e.shout && c.r < 16);
    if (this.state === 'flee') { if (this.loot && scare && c.r < 22) { h.drop(this.x, this.z, this.loot); this.loot = 0; } return this.flee(e, this.loot ? 5.2 : 6.6, dt, w); }
    if (scare) { h.say('chitter', this.x, this.z); return this.leave(); }
    if (random() < dt * .3) h.say('chitter', this.x, this.z);
    const z = sin(this.age * 2.2) * 5 * clamp(c.r / 12); if (c.pSafe && c.fr < c.F.r + .4) { this.face(e.px, e.pz, dt); if (this.t > 22) this.leave(); return; }
    this.go(e.px + z * cos(this.yaw), e.pz - z * sin(this.yaw), c.see && c.r > 9 ? 2.6 : 5.4, dt, w);
    if (c.r < 1.3) { this.loot = h.steal(); this.state = 'flee'; this.t = 0; h.say('chitter', this.x, this.z); }
  }
  wampus(dt, e, h, w, c) {
    if (this.state === 'flee') { this.low = 0; return this.flee(e, 8.5, dt, w); }
    const repel = c.brand || (e.shout && c.r < 14) || c.safe;
    if (this.state === 'charge') {
      this.low = 0; if (repel) { h.say('screech', this.x, this.z); return this.leave(); }
      this.go(e.px, e.pz, this.beam > .2 ? 5 : 7.4, dt, w); if (c.r < 1.5) { h.hit(24, 20, 'The Wampus Cat had been walking its circle all night.'); h.say('screech', this.x, this.z); this.leave(); } if (this.t > 7) { this.state = 'stalk'; this.t = 0; } return;
    }
    this.low = 1; const T = 24 - e.leg * 2, R = max(c.pSafe ? c.F.r + 3 : 8, lerp(21, 8, this.t / T)), a = atan2(this.x - e.px, this.z - e.pz) + this.side * .32; this.go(e.px + sin(a) * R, e.pz + cos(a) * R, 3.1, dt, w);
    if (random() < dt * .22) h.say('growl', this.x, this.z);
    if (c.brand && c.r < 7) return this.leave();
    if ((this.t > T || (e.run && c.r < 17 && this.t > 4)) && !c.pSafe) { this.state = 'charge'; this.t = 0; h.say('screech', this.x, this.z); }
    if (c.pSafe && this.t > T + 8) this.leave();
  }
  mothman(dt, e, h, w, c) {
    const gy = height(this.x, this.z);
    if (this.state === 'flee') { this.flying = true; this.y += dt * 7; const a = this.yaw; this.x += sin(a) * 12 * dt; this.z += cos(a) * 12 * dt; if (this.t > 5) this.dead = true; return; }
    if (this.state === 'swoop') {
      this.flying = true; const tx = this.aim === 'fire' ? c.F.x : e.px, tz = this.aim === 'fire' ? c.F.z : e.pz, q = hypot(tx - this.x, tz - this.z); this.go(tx, tz, 12.5, dt); this.y = lerp(this.y, height(tx, tz) + 1 + clamp(q / 26) * 9, min(1, dt * 3.2));
      if (q < 2) { if (this.aim === 'fire') { h.dimFire(); h.say('wings', this.x, this.z); } else if (e.sheltered || (!e.lamp && !e.brand && !c.see)) { h.say('wings', this.x, this.z); h.stress(6); } else { h.hit(18, 24, 'Two red eyes came down out of the snow, straight at your light.'); h.say('wings', this.x, this.z); } this.passes = (this.passes || 0) + 1; this.leave(); } if (this.t > 6) this.leave(); return;
    }
    this.flying = false; this.y = gy + this.perch; this.face(e.px, e.pz, dt); this.watch += dt * ((e.lamp ? 1 : 0) + (e.brand ? .8 : 0) + (c.see ? .5 : 0) + (e.night ? .25 : .05)); if (c.see) h.stress(dt * 3.2);
    if (c.pSafe && this.age > 14 && c.F.fuel > 25) { this.state = 'swoop'; this.aim = 'fire'; this.t = 0; h.say('moth', this.x, this.z); return; }
    if (this.watch > 8.5) { this.state = 'swoop'; this.aim = 'you'; this.t = 0; h.say('moth', this.x, this.z); }
    this.calm = !e.lamp && !c.see ? (this.calm || 0) + dt : 0; if (this.calm > 9 || c.r > 60) this.leave();
  }
  booger(dt, e, h, w, c) {
    this.throwT = max(0, this.throwT - dt); this.warded = false;
    if (this.state === 'flee') return this.flee(e, 4.2, dt, w);
    if (this.age < 7) { if (((this.kn ??= 0) < 1 && this.age > .4) || (this.kn < 2 && this.age > 4)) { this.kn++; h.say('knock', this.x, this.z); } this.face(e.px, e.pz, dt); return; }
    if (c.brand) { this.warded = true; this.face(e.px, e.pz, dt); this.go(this.x + (this.x - e.px), this.z + (this.z - e.pz), 1.1, dt, w); this.face(e.px, e.pz, dt * 3); this.stare = (this.stare || 0) + dt; if (this.stare > 9) this.leave(); return; }
    if (c.pSafe && c.F.fuel > 70) { this.face(e.px, e.pz, dt); if (c.r > c.F.r + 5) this.go(e.px, e.pz, 1.5, dt, w); this.held = (this.held || 0) + dt; if (this.held > 14) this.leave(); if (random() < dt * .15) h.say('bellow', this.x, this.z); return; }
    this.go(e.px, e.pz, (e.scale > 1.1 ? 3 : 2.65) + (e.shout ? 2 : 0), dt, w); this.rockT = (this.rockT ?? 4) - dt;
    if (c.r > 9 && c.r < 26 && this.rockT < 0) { this.rockT = 7; this.throwT = .7; h.say('bellow', this.x, this.z); h.throwRock(this); }
    if (c.r < 2) { h.hit(34, 26, 'The Wood Booger did not hurry. It never needed to.'); h.say('bellow', this.x, this.z); this.leave(); }
  }
  dispose() { this.scene.remove(this.m.g); this.m.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
}

// Pencil-dark portrait for the field notes
export function portrait(kind, renderer) {
  const W = 220, H = 260, s = new THREE.Scene(), m = MODELS[kind](), cam = new THREE.PerspectiveCamera(30, W / H, .1, 50), rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), k = m.h; s.background = C('#b9c6cc');
  s.add(new THREE.HemisphereLight('#dfeaf2', '#556', 1.6)); const l = new THREE.DirectionalLight('#ffd9a8', 2.4); l.position.set(3, 4, 2); s.add(l); m.anim(1.2, .6, { walk: .5, low: 1, tilt: .3 }); m.g.rotation.y = -.55; s.add(m.g); const D = { notdeer: 6.6, tailypo: 2.9, wampus: 5.2, mothman: 8, booger: 7 }[kind]; const cy = { notdeer: 1.35, tailypo: .55 }[kind] || k * .5; cam.position.set(0, cy + .3, D); cam.lookAt(0, cy, 0);
  renderer.setRenderTarget(rt); renderer.render(s, cam); const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null); rt.dispose();
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y * W + x) * 4, b = ((H - 1 - y) * W + x) * 4; for (let i = 0; i < 3; i++) im.data[b + i] = 255 * Math.pow(px[a + i] / 255, .4545); im.data[b + 3] = 255; } g.putImageData(im, 0, 0); return c;
}

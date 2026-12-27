// Cold Blaze: game rules, player, survival systems, director and interface.
import * as THREE from './three.module.min.js';
import { World, SHELTERS, STOPS, SKIES, mixSky, height, cx, trailPos, trailU, clamp, lerp, smooth, rng, stickGeo, deadfallGeo, packGeo, puffTexture, Build, V, C } from './world.js';
import { Cryptid, KINDS, ORDER, portrait } from './creatures.js';
import { Sound } from './audio.js';
const { sin, cos, PI, hypot, atan2, random, max, min, abs, floor, round } = Math, $ = id => document.getElementById(id);

/* ---------- Tuning ---------- */
const FRONT = [230, 225, 235, 240, 255], NIGHT = [75, 90, 105, 120, 150]; // seconds before each front lands, and how long it lasts
const DIFF = { easy: { k: .7, front: 1.25, label: 'Day hiker' }, normal: { k: 1, front: 1, label: 'Section hiker' }, hard: { k: 1.3, front: .88, label: 'Thru-hiker' } };
const CARRY = 10, WOOD_BURN = 20, FUEL_MAX = 160, SMOKE = 11, SIT_SPEED = 2.2;
const NOTES = [
  'Oct 29. Laurel Hollow. Took the closed section to save a day. Good dry wood uphill of the shelter. A deer watched me eat dinner. It stood very straight. — Juniper, northbound',
  'Oct 30. Tin Cup Gap. Stacked eleven pieces before bed and woke up to six. Heard it chewing under the floor. Whatever it is, it hates my headlamp. — Juniper',
  'Nov 1. Widow’s Bald. Do NOT run on the bald. It paced me for a mile and only came in when I ran. I yelled my throat raw and it left. Down to my last pack of smokes. They help. — Juniper',
  'Nov 2. Lantern Knob. Lamp off. Lamp OFF. It likes the light. I walked the last half mile by the blazes, looking at my boots. — Juniper',
  'Nov 4. The lookout. It knocks three times and then it waits for you to knock back. Don’t. Build the fire taller than you think you need. If I keep it going until sunrise I am going home. — J.',
];
const SOUNDS = { knock: 'Three knocks', twig: 'A branch snaps', deer: 'Something bleats, wrong', mimic: 'It answers in your voice', chitter: 'Chittering', growl: 'A low growl', screech: 'A scream', moth: 'A thin whine overhead', wings: 'Wings', bellow: 'A bellow' };

/* ---------- Setup ---------- */
const canvas = $('view'), W = new World(canvas), snd = new Sound(), scene = W.scene, cam = W.camera, touch = matchMedia('(pointer:coarse)').matches;
const key = 'coldblaze.v1'; let store = {}; try { store = JSON.parse(localStorage.getItem(key)) || {}; } catch { }
const save = () => { try { localStorage.setItem(key, JSON.stringify(store)); } catch { } };
store.journal ||= {}; store.set ||= {}; const set = store.set; set.sens ??= 1; set.quality ??= 'auto'; set.diff ??= 'normal'; if (set.mute) snd.on = false;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const G = { mode: 'title', cryptids: [], items: [], rocks: [], journal: store.journal }, keys = {}, move = { x: 0, y: 0 };
const sky = {}, sky2 = {}, lampL = new THREE.SpotLight('#ffe9c4', 0, 55, .6, 1, .95), fireL = new THREE.PointLight('#ff8a3c', 0, 34, 1.35), handL = new THREE.PointLight('#ff9244', 0, 20, 1.4);
lampL.position.set(.1, .12, 0); lampL.target.position.set(0, .5, -10); cam.add(lampL, lampL.target, handL); handL.position.set(.4, .1, -.7); scene.add(fireL);
if (touch) document.body.classList.add('touch');

/* fire visuals */
const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: W.time, k: { value: 1 }, s: { value: random() * 9 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;uniform float t,k,s;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float y=v.y;vec2 p=vec2(v.x-.5,y);float w=n(vec2(p.x*4.+s,y*3.-t*3.2))*.6+n(vec2(p.x*9.+s,y*6.-t*5.5))*.4;p.x+=(w-.5)*.34*y;float d=abs(p.x)*2.6/(1.02-y*.85)+y*.75-(w-.35)*.55;float a=smoothstep(.95,.8,d)*smoothstep(0.,.07,y);vec3 c=mix(vec3(2.6,1.9,.85),vec3(2.4,.85,.16),smoothstep(.2,.55,d));c=mix(c,vec3(1.3,.22,.05),smoothstep(.55,.9,d));if(a<.02)discard;gl_FragColor=vec4(c,a*k);}` });
const fireG = new THREE.Group(), flames = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.9), flameMat()); m.geometry.translate(0, .95, 0); m.position.set((i - 1) * .2, .05, (i % 2) * .15); m.renderOrder = 5; fireG.add(m); return m; });
const pile = new THREE.Group(); { const b = new Build(), k = C('#2b1d16'); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; b.limb(V(cos(a) * .5, .05, sin(a) * .5), V(cos(a + .4) * .06, .5, sin(a + .4) * .06), .065, .045, 5, k); } pile.add(new THREE.Mesh(b.geo(), W.mat)); const e = new THREE.Mesh(new THREE.CircleGeometry(.5, 12), new THREE.MeshBasicMaterial({ color: '#ff5a1c' })); e.rotation.x = -PI / 2; e.position.y = .09; pile.add(e); pile.ember = e; } fireG.add(pile); scene.add(fireG);

/* sprites: smoke, breath, sparks */
const puff = puffTexture(), parts = Array.from({ length: 80 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false })); s.visible = false; s.renderOrder = 8; scene.add(s); return { s, l: 0 }; }); let pi = 0;
function emit(x, y, z, vx, vy, vz, life, a, b, col, op) { const p = parts[pi++ % 80]; Object.assign(p, { vx, vy, vz, l: life, L: life, a, b, op }); p.s.position.set(x, y, z); p.s.material.color.set(col); p.s.visible = true; }

/* hands */
const mitt = C('#7c3526'), cuff = C('#3b4a52'), hand = s => { const b = new Build().limb(V(s * .085, -.27, .2), V(s * .012, -.05, .035), .045, .034, 9, cuff).blob(V(0, -.012, .006), .031, .043, .04, mitt, .05, 2).limb(V(-s * .018, -.02, .01), V(-s * .036, .022, -.02), .013, .01, 7, mitt); for (let i = 0; i < 4; i++) { const y = .022 - i * .019; b.limb(V(s * .022, y, -.018), V(s * .012, y + .003, -.05), .0115, .0105, 7, mitt).limb(V(s * .012, y + .003, -.05), V(-s * .02, y + .005, -.046), .0105, .009, 7, mitt); } return b; };
const torchG = new THREE.Group(), cigG = new THREE.Group(), viewMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#3a2620', emissiveIntensity: .55 });
torchG.add(new THREE.Mesh(hand(1).limb(V(0, -.16, .03), V(-.03, .4, -.1), .017, .022, 6, C('#3a271b')).geo(), viewMat)); { const f = new THREE.Mesh(new THREE.PlaneGeometry(.2, .36), flameMat()); f.geometry.translate(0, .16, 0); f.position.set(-.03, .36, -.1); f.renderOrder = 22; torchG.add(f); }
cigG.add(new THREE.Mesh(hand(-1).limb(V(.02, .034, -.052), V(.092, .052, -.082), .0052, .0052, 7, C('#f1ede2')).limb(V(-.002, .028, -.043), V(.02, .034, -.052), .0054, .0054, 7, C('#c98d4e')).geo(), viewMat)); const ember = new THREE.Mesh(new THREE.SphereGeometry(.006, 7, 6), new THREE.MeshBasicMaterial({ color: '#ff6a22' })); ember.position.set(.094, .0525, -.083); cigG.add(ember); cam.add(torchG, cigG);

/* ---------- World items ---------- */
const itemMat = W.mat, itemHot = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#e8863a', emissiveIntensity: .32 }), GEO = { stick: stickGeo(), dead: deadfallGeo(), pack: packGeo() };
function addItem(type, x, z, r = random, extra) { const m = new THREE.Mesh(GEO[type], itemMat); m.castShadow = true; m.position.set(x, height(x, z), z); m.rotation.y = r() * 6.3; scene.add(m); const it = { type, x, z, m, reach: type === 'dead' ? 3 : 2.3, ...extra }; G.items.push(it); return it; }
function seedItems(seed) {
  for (const i of G.items) scene.remove(i.m); G.items = []; const r = rng(seed), ok = (x, z) => SHELTERS.every(s => hypot(x - s.x, z - s.z) > 7.5 && hypot(x - s.fx, z - s.fz) > 3);
  SHELTERS.forEach((s, L) => {
    for (let d = STOPS[L] + 22; d < s.d - 30; d += 20 + r() * 16) { const p = trailPos(d, (r() < .5 ? -1 : 1) * (2.6 + r() * 10)); addItem('stick', p.x, p.z, r); }
    const ring = (type, n, a, b) => { for (let i = 0, g = 0; i < n && g < 200; g++) { const q = r() * 6.3, R = a + r() * (b - a), x = s.x + cos(q) * R, z = s.z + sin(q) * R; if (ok(x, z) && abs(trailU(x, z)) > 2) { addItem(type, x, z, r); i++; } } };
    ring('stick', 15, 9, 40); ring('dead', 4, 15, 38);
    for (let i = 0; i < 2; i++) { const p = trailPos(lerp(STOPS[L], s.d, .3 + i * .36 + r() * .1), (r() < .5 ? -1 : 1) * (4 + r() * 4)), roll = r(); addItem('pack', p.x, p.z, r, { loot: { cigs: 1 + (r() < .5), matches: roll < .5 ? 2 : 0, batt: roll >= .5 ? 40 : 0 } }); }
  });
}

/* ---------- Run state ---------- */
const nearFire = r => G.fire.fuel > 0 && hypot(G.p.x - SHELTERS[G.fire.at].fx, G.p.z - SHELTERS[G.fire.at].fz) < r;
const fireR = () => G.fire.fuel > 0 ? 5 + G.fire.fuel / FUEL_MAX * 6 : 0;
function begin(leg = 0, inv = null) {
  G.cryptids.forEach(c => c.dispose()); G.rocks.forEach(r => scene.remove(r.m)); const D = DIFF[set.diff], q = inv || { cond: 100, stress: 8, wood: 0, matches: 5, cigs: 4, batt: 100, stats: { time: 0, smokes: 0, wood: 0, hits: 0 }, seed: random() * 1e9 | 0 };
  const s = leg ? SHELTERS[leg - 1] : null, st = s ? { x: s.fx - s.side * 3, z: s.fz } : trailPos(2);
  Object.assign(G, { mode: 'play', leg, phase: 'trail', F: FRONT[leg] * D.front, T: FRONT[leg] * D.front, nightT: NIGHT[leg], D, storm: .05, cryptids: [], rocks: [], p: { x: st.x, z: st.z, y: 0, yaw: 0, pitch: -.04 }, warmth: 92, stam: 100, lamp: false, torch: 0, sit: false, smoke: 0, shoutCd: 0, shoutT: 0, inv: 0, fire: { at: max(0, leg - 1), fuel: 0, ember: 0 }, spawnT: leg ? 26 : 38, intro: false, phT: 9, hurt: 0, fade: 1, fadeTo: 0, bob: 0, stepD: 0, read: {}, breath: 2, reached: false, warn: {}, winding: 0, ...q, stats: { ...q.stats } });
  seedItems(G.seed); G.p.y = W.floorY(G.p.x, G.p.z); W.stream(-G.p.z, 99); checkpoint(); document.body.dataset.mode = 'play'; hideAll(); drawProfile();
  toast(leg ? `Next: ${SHELTERS[leg].name}. Follow the white blazes.` : 'Follow the white blazes north. Reach Laurel Hollow before the front does.', 7); if (!leg) setTimeout(() => G.mode === 'play' && toast('Pick up sticks as you go. You will need three and a match to start a fire.', 7), 11000);
}
function checkpoint() { const { leg, cond, stress, wood, matches, cigs, batt, stats, seed } = G; store.run = { leg, diff: set.diff, inv: { cond: max(45, cond), stress: min(45, stress), wood, matches: max(2, matches), cigs, batt: max(35, batt), stats: { ...stats }, seed } }; save(); }
function drain(k, v) { G[k] = clamp(G[k] + v, 0, 100); }

/* ---------- Actions ---------- */
function hit(dmg, st, cause) { if (G.inv > 0 || G.mode !== 'play') return; G.inv = 2.4; drain('cond', -dmg * G.D.k); drain('stress', st * G.D.k); G.hurt = 1; G.sit = false; G.smoke = 0; G.stats.hits++; G.cause = cause; snd.play('hit', 0, 1); if (G.cond <= 0) die(cause); }
const hooks = {
  hit, stress: v => drain('stress', v * G.D.k), dimFire() { G.fire.fuel *= .55; toast('Its wings beat the fire down. Feed it.'); },
  steal() { let n = min(3, G.wood); if (n) { G.wood -= n; toast(`It took ${n} piece${n > 1 ? 's' : ''} of wood. Catch it with your light!`); } else if (G.cigs) { G.cigs--; toast('It took a cigarette.'); } else toast('It went through your pack and found nothing.'); drain('stress', 9); return n; },
  drop(x, z, n) { for (let i = 0; i < n; i++) addItem('stick', x + random() * 1.6 - .8, z + random() * 1.6 - .8); toast('It dropped your firewood.'); }, say,
  throwRock(c) { const m = new THREE.Mesh(W.geos[6], W.mat); m.scale.setScalar(.26); scene.add(m); const T = c.r / 13; G.rocks.push({ m, x: c.x, y: c.y + 2.8, z: c.z, vx: (G.p.x - c.x) / T, vz: (G.p.z - c.z) / T, vy: (G.p.y + 1.2 - c.y - 2.8) / T + 4.9 * T }); },
};
function say(k, x, z) { const dx = x - G.p.x, dz = z - G.p.z, r = hypot(dx, dz), a = atan2(dx, dz) - atan2(-sin(G.p.yaw), -cos(G.p.yaw)), q = atan2(sin(a), cos(a)); snd.play(k, -sin(q), r); if (SOUNDS[k] && r < 60) caption(SOUNDS[k] + (abs(q) < .7 ? ', ahead' : abs(q) > 2.4 ? ', behind you' : q > 0 ? ', to your left' : ', to your right')); }
function shout() { if (G.shoutCd > 0 || G.mode !== 'play') return; G.shoutCd = 11; G.shoutT = .5; drain('stam', -22); snd.play('shout', 0, 1); caption('You shout into the trees'); G.sit = false; }
function toggleLamp() { if (G.mode !== 'play') return; if (!G.lamp && G.batt <= 0) return toast('The headlamp battery is dead.'); G.lamp = !G.lamp; snd.play('click', 0, 1); }
function smoke() {
  if (G.mode !== 'play') return; if (G.smoke > 0) { G.smoke = 0; return toast('You pinch it out.'); } if (!G.cigs) return toast('No cigarettes left. Check packs along the trail and the shelter register.');
  snd.play('match', 0, 1); G.cigs--; G.smoke = SMOKE; G.stats.smokes++; if (!G.warn.smoke) { G.warn.smoke = 1; toast('Smoking settles you anywhere. Sitting at a fire, it settles you twice as fast.'); }
}
function brand() { if (G.torch > 0) { G.torch = 0; snd.play('whoosh', 0, 1); return; } if (!nearFire(3.6)) return toast('You need a lit fire to take a brand from.'); if (G.fire.fuel < 15) return toast('The fire is too low to spare a brand.'); G.fire.fuel -= 10; G.torch = 80; G.sit = false; snd.play('whoosh', 0, 1); toast('A burning brand. The cat fears it. The big one respects it.'); }
function feed(i, sparked) {
  const f = G.fire; if (f.at !== i) { f.at = i; f.fuel = 0; f.ember = 0; }
  if (f.fuel <= 0) { if (G.wood < (f.ember > 0 ? 1 : 3)) return toast(f.ember > 0 ? 'The coals are still hot. One piece would catch.' : `You need 3 pieces of wood to start a fire. You have ${G.wood}.`); if (f.ember > 0) { G.wood--; f.fuel = 25; } else { if (!sparked) { if (!G.matches) return; G.matches--; } G.wood -= 3; f.fuel = 60; snd.play('match', 0, 1); } snd.play('whoosh', 0, 2); if (!G.warn.sit) { G.warn.sit = 1; toast('It caught. Sit by it to calm down. Keep it fed until the front passes.', 6); } return; }
  if (!G.wood) return toast('No wood left. There is more in the trees.'); if (f.fuel > FUEL_MAX - 8) return toast('The fire is as tall as it will go.'); G.wood--; f.fuel = min(FUEL_MAX, f.fuel + WOOD_BURN); snd.play('wood', 0, 2); for (let k = 0; k < 6; k++) spark();
}
function sit() { if (G.sit) { G.sit = false; return; } if (!nearFire(4.4)) return toast('Get a fire going first.'); G.sit = true; const s = SHELTERS[G.fire.at]; G.p.yaw = atan2(-(s.fx - G.p.x), -(s.fz - G.p.z)); G.p.pitch = -.16; if (!G.warn.time) { G.warn.time = 1; toast('Time passes faster while you sit. Move to stand up.'); } }
function openRegister(i) {
  const n = $('note'); if (!G.read[i]) { G.read[i] = 1; const got = [3, 2, 3, 3, 4][i]; G.cigs += got; G.matches += 2; G.batt = min(100, G.batt + 45); $('noteLoot').textContent = `In the box: ${got} cigarettes, 2 matches and a spare battery.`; } else $('noteLoot').textContent = 'The box is empty now.';
  $('noteTitle').textContent = SHELTERS[i].name + ' register'; $('noteText').textContent = NOTES[i]; show('note'); snd.play('paper', 0, 1);
}
let actions = [], actSig = '', holdT = 0, holding = false;
function findActions() {
  const p = G.p, A = [], fx = -sin(p.yaw), fz = -cos(p.yaw), facing = (x, z) => { const dx = x - p.x, dz = z - p.z, r = hypot(dx, dz) || 1; return r < .9 || (dx * fx + dz * fz) / r > .35; };
  let best = null, br = 9; for (const i of G.items) { const r = hypot(i.x - p.x, i.z - p.z); i.m.visible = r < 120; i.m.material = r < 9 ? itemHot : itemMat; if (r < i.reach && r < br && facing(i.x, i.z)) { best = i; br = r; } }
  const s = SHELTERS.find(s => hypot(p.x - s.fx, p.z - s.fz) < 12), atRing = s && hypot(p.x - s.fx, p.z - s.fz) < 3.6, bx = s && s.x + 1.2 * s.side, bz = s && s.z + 1.5 * s.side;
  if (s && hypot(p.x - bx, p.z - bz) < 1.9) A.push({ k: 'e', t: G.read[s.i] ? 'Read the register' : 'Open the register box', f: () => openRegister(s.i) });
  else if (best && !G.sit) {
    if (best.type === 'pack') A.push({ k: 'e', t: 'Search the lost pack', f: () => { const l = best.loot, o = []; if (l.cigs) o.push(`${l.cigs} cigarette${l.cigs > 1 ? 's' : ''}`); if (l.matches) o.push(`${l.matches} matches`); if (l.batt) o.push('a battery'); G.cigs += l.cigs; G.matches += l.matches; G.batt = min(100, G.batt + l.batt); toast('Found ' + o.join(' and ') + '.'); take(best); snd.play('paper', 0, 1); } });
    else if (G.wood >= CARRY) A.push({ k: '', t: 'Your arms are full (10 pieces)' });
    else if (best.type === 'stick') A.push({ k: 'e', t: 'Pick up firewood', f: () => { G.wood++; G.stats.wood++; take(best); snd.play('wood', 0, 2); } });
    else A.push({ k: 'e', t: 'Hold to break up deadfall', hold: 2.2, f: () => { const n = min(4, CARRY - G.wood); G.wood += n; G.stats.wood += n; take(best); snd.play('crack', 0, 1); toast(`${n} pieces of wood.`); } });
  }
  if (atRing) { const lit = G.fire.at === s.i && G.fire.fuel > 0, hot = G.fire.at === s.i && G.fire.ember > 0; if (!A.length) A.push({ k: 'e', t: lit ? `Add wood (${G.wood} left)` : hot ? 'Wake the coals (1 wood)' : `Build a fire (3 wood, 1 match)`, f: () => feed(s.i), ...(!lit && !hot && !G.matches && G.wood >= 3 ? { t: 'No matches. Hold to strike sparks', hold: 7, f: () => feed(s.i, true) } : {}) }); if (lit) { A.push({ k: 'r', t: G.sit ? 'Stand up' : 'Sit by the fire', f: sit }); if (!G.torch) A.push({ k: 't', t: 'Take a burning brand', f: brand }); } }
  return A;
}
function take(i) { scene.remove(i.m); G.items.splice(G.items.indexOf(i), 1); }
function trigger(k) { const a = actions.find(a => a.k === k); if (a && a.f && !a.hold) { a.f(); return true; } return false; }

/* ---------- Director: who is out there, and when ---------- */
function director(dt) {
  const night = G.phase === 'night', prog = (-G.p.z - STOPS[G.leg]) / (STOPS[G.leg + 1] - STOPS[G.leg]); G.spawnT -= dt; const live = G.cryptids.filter(c => !c.phantom && c.state !== 'flee').length, cap = G.leg >= 3 || (G.leg === 2 && night) ? 2 : 1;
  if (G.spawnT < 0 && live < cap && (night || prog > .16)) {
    const pool = ORDER.slice(0, G.leg + 1).filter(k => !G.cryptids.some(c => c.kind === k)); let k = pool[floor(random() * pool.length)]; if (!G.intro && pool.includes(ORDER[G.leg])) { k = ORDER[G.leg]; G.intro = true; } else if (random() < .35 && pool.includes(ORDER[G.leg])) k = ORDER[G.leg];
    if (k) spawn(k); G.spawnT = (night ? 21 - G.leg * 2 : 33 - G.leg * 3.4) * (.75 + random() * .5) / G.D.k;
  }
  if (G.stress > 65 && (G.phT -= dt) < 0) { G.phT = 7 + random() * 8; const a = G.p.yaw + (random() < .5 ? 1 : -1) * (.75 + random() * .3), R = 13 + random() * 7; G.cryptids.push(new Cryptid(ORDER[floor(random() * min(5, G.leg + 2))], G.p.x - sin(a) * R, G.p.z - cos(a) * R, scene, true)); }
}
function spawn(k) {
  const d = -G.p.z, vis = min(44, G.vis * .8); let x, z; if (k === 'booger' && G.phase !== 'night') { const p = trailPos(max(0, d - 34), 4); x = p.x; z = p.z; }
  else if (k === 'mothman') { const p = trailPos(d + min(30, vis), (random() < .5 ? -1 : 1) * 8); x = p.x; z = p.z; const t = W.near(x, z).filter(t => t.t < 5).sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z))[0]; if (t) { x = t.x; z = t.z; } }
  else { const a = G.phase === 'night' ? random() * 6.3 : G.p.yaw + (random() < .5 ? 1 : -1) * (.3 + random() * .5), R = k === 'notdeer' ? vis : 32; x = G.p.x - sin(a) * R; z = G.p.z - cos(a) * R; }
  G.cryptids.push(new Cryptid(k, x, z, scene)); if (k === 'wampus') say('growl', x, z); if (k === 'mothman') say('wings', x, z); if (k === 'notdeer') say('twig', x, z); if (k === 'tailypo') say('chitter', x, z);
}
function sighted(c) { if (c.phantom || c.logged || c.seen < .9 || c.r > G.vis) return; c.logged = true; if (!G.journal[c.kind]) { G.journal[c.kind] = { leg: G.leg }; save(); snd.sting(); drain('stress', 9); toast(`${KINDS[c.kind].name}. Written in your field notes (J).`, 6); } }

/* ---------- Simulation step ---------- */
function update(dt) {
  const p = G.p, k = G.D.k, night = G.phase === 'night', shel = SHELTERS[G.leg], ts = G.sit ? SIT_SPEED : 1; G.stats.time += dt;
  // clock and weather
  const f = 1 - G.T / G.F, home = hypot(p.x - shel.x, p.z - shel.z) < 42; if (home && !G.reached) { G.reached = true; toast(night ? `${shel.name}. Get a fire going, now.` : `${shel.name}. Gather firewood before the front lands.`, 6); }
  if (!night) { G.T -= dt * ts; if (G.T < 40 && !G.warn['f' + G.leg]) { G.warn['f' + G.leg] = 1; toast(home ? 'The light is going. The front is almost here.' : 'The front is right behind you. Move.', 5); } if (G.T <= 0) { G.phase = 'night'; G.T = 0; G.spawnT = min(G.spawnT, 9); toast(home ? 'The storm is here. Keep the fire going until it passes.' : 'The storm caught you in the open. Find the shelter.', 6); snd.play('wings', 0, 9); } }
  else if (home) { G.nightT -= dt * ts; if (G.nightT <= 0) return passNight(); }
  const want = night ? min(1, .7 + G.leg * .06) * smooth(0, 14, G.nightT + 4) : .04 + G.leg * .05 + Math.pow(f, 3) * .4; G.storm += clamp(want - G.storm, -dt * .12, dt * .12); const dark = night ? 1 : smooth(.55, 1, f);
  // movement
  const load = 1 - G.wood * .012, u = trailU(p.x, p.z); let mx = move.x + (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), my = move.y + (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0); const ml = hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (ml > .3 && G.sit) G.sit = false; const busy = holding && actions.some(a => a.hold), run = (keys.shift || G.runBtn) && my > .3 && G.stam > 4 && !G.winded && !G.smoke && !G.sit && !busy; let sp = 0;
  if (ml > .08 && !G.sit && !busy) { sp = (run ? 5.1 : 3.05) * load * (abs(u) > 2.6 ? .87 : 1) * (1 - G.storm * .16) * (G.smoke ? .75 : 1) * (G.cond < 30 ? .86 : 1) * min(1, ml); const sx = mx * cos(p.yaw) - my * sin(p.yaw), sz = -mx * sin(p.yaw) - my * cos(p.yaw), gx = height(p.x + sx * .6, p.z + sz * .6) - height(p.x, p.z); sp *= clamp(1 - gx * .55, .45, 1.12); p.x += sx * sp * dt; p.z += sz * sp * dt; W.collide(p); }
  const uu = trailU(p.x, p.z); if (abs(uu) > 88) p.x = cx(-p.z) + clamp(uu, -88, 88); if (abs(uu) > 62 && !(G.lostT > 0)) { G.lostT = 12; toast('You are losing the trail. Turn back.'); } G.lostT = max(0, (G.lostT || 0) - dt); p.z = clamp(p.z, -(STOPS[5] + 60), 8);
  p.y = lerp(p.y, W.floorY(p.x, p.z), min(1, dt * 11)); G.bob += sp * dt; G.stepD += sp * dt; if (G.stepD > (run ? 1.25 : .88)) { G.stepD = 0; G.foot = -(G.foot || 1); const fl = W.floorY(p.x, p.z) > height(p.x, p.z) + .2; snd.step(G.storm, fl); if (!fl) W.print(p.x + cos(p.yaw) * .15 * G.foot, p.z - sin(p.yaw) * .15 * G.foot, p.yaw); }
  drain('stam', run ? -dt * 15 : dt * (sp ? 8 : 15) * (G.smoke ? .5 : 1)); if (G.stam < 5) G.winded = true; if (G.stam > 30) G.winded = false; G.running = run;
  // fire
  const F = G.fire, FS = SHELTERS[F.at]; if (F.fuel > 0) { F.fuel -= dt * ts * (1 + G.storm * .25); if (F.fuel <= 0) { F.fuel = 0; F.ember = 35; if (hypot(p.x - FS.fx, p.z - FS.fz) < 60) { toast('The fire is out. The coals will hold for half a minute.'); drain('stress', 8); } } } else F.ember = max(0, F.ember - dt * ts); if (G.sit && F.fuel <= 0) G.sit = false; if (F.fuel > 0 && F.fuel < 22 && !(F.low > 0) && nearFire(40)) { F.low = 25; toast('The fire is burning low.'); } F.low = max(0, (F.low || 0) - dt);
  if (G.torch > 0) { G.torch -= dt * (1 + G.storm * .4); if (G.torch <= 0) { G.torch = 0; toast('The brand burns out.'); } } if (G.lamp) { G.batt -= dt * .42; if (G.batt <= 0) { G.batt = 0; G.lamp = false; toast('The headlamp dies.'); } }
  // body
  const roof = W.underRoof(p.x, p.z), fd = F.fuel > 0 ? hypot(p.x - FS.fx, p.z - FS.fz) : 99, heat = F.fuel > 0 ? clamp((7.5 - fd) / 4.5) * (.5 + F.fuel / FUEL_MAX) : 0; G.cosy = heat > .2;
  drain('warmth', dt * (heat * 5.2 + (G.torch ? .22 : 0) - (.17 + dark * .22 + G.storm * .72) * k * (roof ? .5 : 1) * (run ? .6 : 1)));
  let st = .11 + dark * .17 + G.storm * .12; if (dark > .6 && !G.lamp && !G.torch && fd > 11) st += .22; if (G.warmth < 25) st += .3; if (roof) st -= .08; st *= k; for (const c of G.cryptids) if (c.look && c.kind !== 'mothman') st += (c.phantom ? 2.4 : 1.5) * clamp(1.2 - c.r / G.vis) * k; if (fd < 7) st -= .75; if (G.sit) st -= 2.1; if (G.smoke > 0) st -= G.sit ? 5.4 : 3; drain('stress', st * dt);
  if (G.smoke > 0) { G.smoke = max(0, G.smoke - dt); }
  if (G.warmth <= 0) { drain('cond', -dt * 1.7 * k); G.cause = 'You sat down in the snow for a minute, to rest.'; } if (G.stress >= 100) { drain('cond', -dt * 1.5 * k); G.cause = 'You ran from something that was not there, away from the blazes.'; if (!(G.panT > 0)) { G.panT = 14; toast('You are panicking. Smoke, or get to a fire.'); } } G.panT = max(0, (G.panT || 0) - dt); if (G.cosy && G.warmth > 45 && G.stress < 70) drain('cond', dt * (G.sit ? 1.1 : .4)); if (G.cond <= 0) return die(G.cause);
  for (const q of ['inv', 'shoutCd', 'shoutT']) G[q] = max(0, G[q] - dt); G.hurt = max(0, G.hurt - dt * .7);
  // cryptids
  director(dt); G.vis = clamp(1.75 / (W.scene.fog.density || .01), 26, 60); const env = { px: p.x, pz: p.z, yaw: p.yaw, leg: G.leg, night: dark > .7, fire: { lit: F.fuel > 0, x: FS.fx, z: FS.fz, fuel: F.fuel, r: fireR() }, lamp: G.lamp, brand: G.torch > 0, run, shout: G.shoutT > 0, sheltered: roof, vis: G.vis, scale: k };
  for (const c of G.cryptids) { c.update(dt, env, hooks, W); if (G.mode !== 'play') return; sighted(c); } G.cryptids = G.cryptids.filter(c => { if (c.dead) c.dispose(); return !c.dead; });
  G.rocks = G.rocks.filter(r => { r.vy -= 9.8 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.m.position.set(r.x, r.y, r.z); r.m.rotation.x += dt * 5; if (hypot(r.x - p.x, r.z - p.z) < .8 && abs(r.y - p.y - 1) < 1.3) { hit(11, 9, 'A stone the size of a loaf came out of the dark.'); r.y = -999; } if (r.y < height(r.x, r.z)) { scene.remove(r.m); if (r.y > -900) snd.play('stomp', 0, 6); return false; } return true; });
  // interaction
  actions = findActions(); const h = actions.find(a => a.hold); if (h && holding) { holdT += dt; if (random() < dt * 5) snd.play('twig', 0, 9); if (holdT > h.hold) { holdT = 0; holding = false; h.f(); } } else holdT = 0;
}
function passNight() {
  G.phase = 'lull'; G.mode = 'fade'; G.fadeTo = 1; const last = G.leg === 4; setTimeout(() => {
    G.cryptids.forEach(c => c.dispose()); G.cryptids = []; if (last) return win();
    G.leg++; Object.assign(G, { phase: 'trail', F: FRONT[G.leg] * G.D.front, nightT: NIGHT[G.leg], spawnT: 24, intro: false, reached: false, storm: .1, sit: false, mode: 'play', fadeTo: 0 }); G.T = G.F; drain('warmth', 15); drain('cond', 10); checkpoint(); drawProfile();
    toast(`A gap in the weather. ${SHELTERS[G.leg].name} is ${((STOPS[G.leg + 1] - STOPS[G.leg]) / 100).toFixed(1)} miles north, and there is another front behind you.`, 8); snd.tune();
  }, calm ? 300 : 1900);
}
function die(cause) { G.mode = 'dead'; G.cond = 0; $('endTitle').textContent = 'The trail keeps you'; $('endText').textContent = cause || 'The cold got in.'; endStats(); $('retry').textContent = G.leg ? `Try again from ${SHELTERS[G.leg - 1].name}` : 'Try again'; $('retry').hidden = false; snd.sting(); show('end'); }
function win() { G.mode = 'won'; G.fadeTo = 0; G.fade = 1; store.run = null; store.won = true; save(); $('endTitle').textContent = 'Sunrise'; $('endText').textContent = 'The storm goes out over the valley and the snow turns pink. Your fire is still burning. A plow is working its way up the forest road, and nothing in the trees is looking at you.'; endStats(); $('retry').hidden = true; const s = SHELTERS[4]; G.p.yaw = .9; G.p.pitch = .02; G.sit = true; G.fire.fuel = 70; snd.tune(); show('end'); }
function endStats() { const s = G.stats, m = floor(s.time / 60); $('endStats').replaceChildren(...[[`${(clamp(-G.p.z, 0, 1800) / 100).toFixed(1)} mi`, 'walked north'], [`${m}:${String(floor(s.time % 60)).padStart(2, '0')}`, 'on the trail'], [s.wood, 'wood gathered'], [s.smokes, 'smoked'], [`${Object.keys(G.journal).length} of 5`, 'cryptids recorded']].map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('b'); x.textContent = a; d.append(x, b); return d; })); }

/* ---------- Presentation ---------- */
function spark() { const s = SHELTERS[G.fire.at]; emit(s.fx + random() * .5 - .25, s.y + .6, s.fz + random() * .5 - .25, random() - .5, 1.6 + random() * 1.6, random() - .5, .9 + random() * .7, .05, .02, '#ffb055', 1); }
const v3 = new THREE.Vector3();
function present(dt) {
  const t = W.time.value, p = G.p, title = G.mode === 'title'; let storm = G.storm, k = title ? .78 : 1 - G.T / G.F, L = title ? 0 : G.leg;
  mixSky(SKIES.day, SKIES.grey, [0, .45, .85, .8, 1][L], sky2); if (G.mode === 'won') { mixSky(SKIES.dawn, SKIES.dawn, 0, sky); storm = .03; } else if (G.phase === 'night') { mixSky(SKIES.dusk, SKIES.night, 1, sky); } else if (k < .72) mixSky(sky2, SKIES.dusk, smooth(.35, .72, k), sky); else mixSky(SKIES.dusk, SKIES.night, smooth(.74, 1, k), sky);
  const dark = G.mode === 'won' ? 0 : G.phase === 'night' ? 1 : smooth(.7, 1, k);
  if (title) { const s = SHELTERS[0], a = calm ? 0 : sin(t * .06) * .35, x = s.fx - 7.2 + a, z = s.fz + 8.5; cam.position.set(x, height(x, z) + 1.75, z); cam.rotation.set(.045, -.66 + a * .05 + (innerWidth > innerHeight ? .24 : 0), 0); }
  else { const b = calm ? 0 : 1, run = G.running ? 1.5 : 1, e = lerp(cam.userData.e ?? 1.68, G.sit ? 1.0 : 1.68, min(1, dt * 4)); cam.userData.e = e; const sh = G.stress > 70 ? (G.stress - 70) / 30 * .012 * b : 0; cam.position.set(p.x + cos(p.yaw) * sin(G.bob * 3.4) * .025 * b, p.y + e + abs(sin(G.bob * 3.4)) * .045 * run * b, p.z - sin(p.yaw) * sin(G.bob * 3.4) * .025 * b); cam.rotation.set(p.pitch + sin(t * 1.1) * .003 * b + sh * sin(t * 13) + G.hurt * .06 * sin(t * 30) * b, p.yaw + sh * sin(t * 11 + 2), G.hurt * .05 * b); }
  W.applySky(sky, storm, dt, G.phase === 'night' || G.mode === 'won' ? 0 : smooth(.05, .9, k) * .9 + .1, dark * (1 - storm), cam.position);
  // fire
  const F = G.fire, S = SHELTERS[F.at], q = F.fuel / FUEL_MAX, fl = .86 + .14 * sin(t * 11) * sin(t * 7.3) + random() * .06; fireG.position.set(S.fx, S.y + .02, S.fz); pile.visible = F.fuel > 0 || F.ember > 0; pile.ember.material.color.set('#ff5a1c').multiplyScalar(F.fuel > 0 ? 1.7 : clamp(F.ember / 35)); const a = atan2(cam.position.x - S.fx, cam.position.z - S.fz);
  flames.forEach((m, i) => { m.visible = F.fuel > 0; m.rotation.y = a; const z = (.42 + q * 1.05) * (1 - i % 2 * .22); m.scale.set(z * (1 - .1 * i), z * (.95 + .1 * sin(t * 6 + i * 2)), 1); }); fireL.position.set(S.fx, S.y + 1 + q * .5, S.fz); fireL.intensity = F.fuel > 0 ? (16 + q * 52) * fl * (.3 + dark * .7) : F.ember > 0 ? 2 : 0;
  if (F.fuel > 0 && cam.position.distanceTo(fireG.position) < 60) { if (random() < dt * 7) spark(); if (random() < dt * 5) emit(S.fx, S.y + 1 + q, S.fz, .3 + storm * 2.4, 1.3, .2, 3.4, .5, 2.6, sky.fog, .16); }
  // hands and light
  lampL.intensity = G.lamp && !title ? 95 * (G.batt < 12 ? .5 + random() * .5 : 1) * (.35 + dark * .65) : 0; const T = !title && G.torch > 0; torchG.visible = T; handL.intensity = T ? 11 * fl * (.4 + dark * .6) : 0; if (T) { torchG.position.set(.36, -.3 + sin(G.bob * 3.4) * .012, -.62); torchG.rotation.set(-.1, 0, -.08 + sin(t * 1.4) * .02); torchG.children[1].scale.setScalar(.7 + .5 * clamp(G.torch / 40)); }
  const c = cigG, on = !title && G.smoke > 0; c.visible = on; if (on) { const e = SMOKE - G.smoke, cy = e % 3.6, up = smooth(0, .7, cy) * (1 - smooth(1.7, 2.3, cy)); c.position.set(lerp(-.27, -.085, up), lerp(-.27, -.175, up), lerp(-.5, -.36, up)); c.rotation.set(0, lerp(.2, -.35, up), lerp(.1, 0, up)); ember.material.color.set('#ff5a18').multiplyScalar(.8 + (cy > .7 && cy < 1.7 ? 2.4 : 0)); if (cy > .7 && G.drag !== floor(e / 3.6)) { G.drag = floor(e / 3.6); snd.play('draw', 0, 1); } if (cy > 2.1 && cy < 2.7) { cam.localToWorld(v3.set(0, -.09, -.3)); if (G.ex !== G.drag) { G.ex = G.drag; snd.play('exhale', 0, 1); } if (random() < dt * 34) emit(v3.x, v3.y, v3.z, -sin(p.yaw) * .7 + storm, .18, -cos(p.yaw) * .7, 2.2, .06, .8, '#c9d2d6', .3); } if (random() < dt * 9) { cam.localToWorld(v3.copy(c.position).add(ember.position)); emit(v3.x, v3.y, v3.z, storm * .6, .22, 0, 1.6, .012, .16, '#c9d2d6', .3); } } else { G.drag = G.ex = -1; }
  if (G.mode === 'play' && !on && (G.breath -= dt) < 0) { G.breath = G.running ? 1.1 : 3.2; cam.localToWorld(v3.set(0, -.1, -.35)); for (let i = 0; i < 3; i++) emit(v3.x, v3.y, v3.z, -sin(p.yaw) * .5 + storm, .1, -cos(p.yaw) * .5, 1.1, .05, .45, sky.fog, .16); }
  for (const p of parts) if (p.l > 0) { p.l -= dt; const s = p.s, f = 1 - p.l / p.L; s.position.x += p.vx * dt; s.position.y += p.vy * dt; s.position.z += p.vz * dt; s.scale.setScalar(lerp(p.a, p.b, f)); s.material.opacity = p.op * (1 - f) * min(1, f * 8 + .3); if (p.l <= 0) s.visible = false; }
  const P = W.postU, st = title ? 0 : clamp((G.stress - 30) / 70); P.stress.value = lerp(P.stress.value, st, min(1, dt * 2)); P.beat.value = calm ? 0 : Math.exp(-(performance.now() - (snd.beatAt || 0)) / 200); P.cold.value = title ? .12 : clamp((55 - G.warmth) / 55) * .95 + storm * .08; P.hurt.value = title ? 0 : max(G.hurt, G.cond < 25 ? .25 : 0); G.fade = lerp(G.fade ?? 0, G.fadeTo || 0, min(1, dt * 2.6)); P.fade.value = G.fade; P.warm.value = !title && G.cosy ? .8 : 0;
  const fd = F.fuel > 0 ? hypot(cam.position.x - S.fx, cam.position.z - S.fz) : 99; snd.update(dt, { storm, fire: clamp(1 - fd / 22) * (.4 + q), stress: title ? 0 : G.stress / 100, roof: !title && W.underRoof(p.x, p.z), cosy: title || (G.cosy && G.sit) });
}

/* ---------- Interface ---------- */
let toasts = 0; function toast(s, sec = 4) { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(toasts); toasts = setTimeout(() => $('toast').classList.remove('on'), sec * 1000); }
let capT = 0; function caption(s) { $('caption').textContent = s; $('caption').classList.add('on'); clearTimeout(capT); capT = setTimeout(() => $('caption').classList.remove('on'), 2600); }
const panels = ['menu', 'pause', 'note', 'journal', 'end']; function hideAll() { panels.forEach(i => $(i).hidden = true); }
function show(id) { hideAll(); $(id).hidden = false; document.body.dataset.mode = id; keysOff(); if (document.pointerLockElement) document.exitPointerLock(); if (G.mode === 'play') { G.mode = 'paused'; } $(id).querySelector('button.main:not([hidden]),button:not([hidden])')?.focus({ preventScroll: true }); }
function keysOff() { for (const k in keys) keys[k] = false; move.x = move.y = 0; holding = false; G.runBtn = false; $('bRun').setAttribute('aria-pressed', false); }
function resume() { hideAll(); if (G.mode === 'paused') G.mode = 'play'; document.body.dataset.mode = 'play'; lock(); }
function lock() { if (touch) return; try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => { }); } catch { } document.activeElement?.blur?.(); }
function drawProfile() { const a = STOPS[G.leg], b = STOPS[G.leg + 1], n = 48, H = []; for (let i = 0; i <= n; i++) H.push(height(cx(lerp(a, b, i / n)), -lerp(a, b, i / n))); const lo = min(...H), hi = max(...H), y = h => 34 - (h - lo) / (hi - lo || 1) * 22; G.prof = H.map(y); const pts = G.prof.map((v, i) => `${(i / n * 300).toFixed(1)},${v.toFixed(1)}`).join(' '); $('ridge').setAttribute('points', `0,44 ${pts} 300,44`); $('line').setAttribute('points', pts); $('from').textContent = G.leg ? SHELTERS[G.leg - 1].name : 'Trailhead'; $('to').textContent = SHELTERS[G.leg].name; $('goal').setAttribute('transform', `translate(292,${G.prof[n] - 1})`); }
const fmt = s => `${floor(max(0, s) / 60)}:${String(floor(max(0, s) % 60)).padStart(2, '0')}`; let hudT = 0; const last = {}, put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
function hud() {
  for (const [id, v] of [['mCond', G.cond], ['mWarm', G.warmth], ['mStress', G.stress], ['mStam', G.stam]]) { const q = round(v); if (last[id] !== q) { last[id] = q; const e = $(id); e.style.setProperty('--v', q + '%'); e.setAttribute('aria-valuenow', q); e.classList.toggle('bad', id === 'mStress' ? q > 70 : q < 25); } }
  put('nWood', `${G.wood}/${CARRY}`); put('nMatch', String(G.matches)); put('nCig', String(G.cigs)); put('nBatt', round(G.batt) + '%'); $('bLamp').setAttribute('aria-pressed', G.lamp); $('iTorch').hidden = !(G.torch > 0); put('nTorch', round(G.torch) + 's'); $('iFire').hidden = !(G.fire.fuel > 0 && nearFire(45)); put('nFire', fmt(G.fire.fuel / (1 + G.storm * .25)));
  const n = G.phase === 'night'; put('clock', n ? (hypot(G.p.x - SHELTERS[G.leg].x, G.p.z - SHELTERS[G.leg].z) < 42 ? `Storm passes in ${fmt(G.nightT)}` : 'Storm overhead. Get to the shelter.') : `Front lands in ${fmt(G.T)}`); $('clock').classList.toggle('bad', n || G.T < 40);
  const a = STOPS[G.leg], b = STOPS[G.leg + 1], x = clamp((-G.p.z - a) / (b - a)) * 300, i = min(47, floor(x / 300 * 48)); $('you').setAttribute('transform', `translate(${x.toFixed(1)},${lerp(G.prof[i], G.prof[i + 1], x / 300 * 48 - i).toFixed(1)})`); $('front').setAttribute('width', (n ? 300 : (1 - G.T / G.F) * 300).toFixed(1));
  const sig = actions.map(a => a.k + a.t).join('|'); if (sig !== actSig) { actSig = sig; $('acts').replaceChildren(...actions.map(a => { const b = document.createElement('button'); b.className = 'act'; if (a.k) { const k = document.createElement('kbd'); k.textContent = a.k.toUpperCase(); b.append(k); } b.append(a.t); if (a.hold) { const i = document.createElement('i'); i.id = 'hold'; b.append(i); } b.onpointerdown = e => { e.preventDefault(); if (a.hold) holding = true; else trigger(a.k); }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => { if (a.hold) holding = false; }; return b; })); } const h = $('hold'); if (h) { const a = actions.find(a => a.hold); h.style.width = a ? holdT / a.hold * 100 + '%' : 0; }
}
const shots = {}; function journal() { G.back = G.mode === 'title' ? 'menu' : 'play'; $('pages').replaceChildren(...ORDER.map(k => { const K = KINDS[k], got = G.journal[k], a = document.createElement('article'), h = document.createElement('h3'), p = document.createElement('p'); h.textContent = got ? K.name : 'Not yet seen'; p.textContent = got ? K.seen : `Somewhere past ${K.leg ? SHELTERS[K.leg - 1].name : 'the trailhead'}.`; const f = document.createElement('div'); f.className = 'shot'; if (got) f.append(shots[k] ||= portrait(k, W.renderer)); a.append(f, h, p); if (got) { const t = document.createElement('p'); t.className = 'tip'; t.textContent = K.tip; a.append(t); } return a; })); show('journal'); }
function menu() { G.mode = 'title'; G.cryptids.forEach(c => c.dispose()); Object.assign(G, { cryptids: [], T: 1, F: 1, phase: 'trail', storm: .16, leg: 0, fire: { at: 0, fuel: 110, ember: 0 }, p: { x: SHELTERS[0].fx, z: SHELTERS[0].fz + 5, y: 0, yaw: 0, pitch: 0 }, fade: 1, fadeTo: 0, hurt: 0, sit: false, torch: 0, smoke: 0, cosy: false, stress: 0, warmth: 100, cond: 100 }); W.stream(STOPS[1] + 10, 99); const r = store.run; $('cont').hidden = !(r && r.leg); if (r && r.leg) $('cont').textContent = `Continue from ${SHELTERS[r.leg - 1].name}`; $('cont').classList.toggle('main', !!(r && r.leg)); show('menu'); }
$('start').onclick = () => { snd.start(); begin(0); lock(); }; $('cont').onclick = () => { snd.start(); const r = store.run; set.diff = r.diff; begin(r.leg, r.inv); lock(); };
$('retry').onclick = () => { snd.start(); const r = store.run; begin(r.leg, r.inv); lock(); }; for (const b of document.querySelectorAll('[data-menu]')) b.onclick = menu; for (const b of document.querySelectorAll('[data-journal]')) b.onclick = journal; $('resume').onclick = resume; $('noteClose').onclick = resume; $('jClose').onclick = () => G.back === 'menu' ? show('menu') : resume();
for (const r of document.querySelectorAll('[name=diff]')) { r.checked = r.value === set.diff; r.onchange = () => { set.diff = r.value; save(); }; }
$('sens').value = set.sens; $('sens').oninput = e => { set.sens = +e.target.value; save(); }; const applyQ = () => W.setQuality(set.quality === 'auto' ? autoQ : +set.quality); let autoQ = touch ? 1 : 2; $('qual').value = set.quality; $('qual').onchange = e => { set.quality = e.target.value; if (set.quality !== 'auto') W.scale = scale = 1; save(); applyQ(); };
const muteLabel = () => { for (const b of document.querySelectorAll('[data-mute]')) b.textContent = snd.on ? 'Sound on' : 'Sound off'; }; for (const b of document.querySelectorAll('[data-mute]')) b.onclick = () => { snd.start(); set.mute = !snd.toggle(); save(); muteLabel(); }; muteLabel();
for (const b of document.querySelectorAll('[data-full]')) b.onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => toast('Full screen is not available here.')); };
const pause = () => { if (G.mode === 'play') { $('perf').textContent = `${fps ? round(fps) + ' frames a second at ' : ''}${W.res}${gpu ? ', drawn by ' + gpu : ''}`; show('pause'); } };
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (/^(input|select)$/i.test(e.target.tagName) && G.mode !== 'play') return; if (G.mode === 'play' && (k.startsWith('arrow') || k === ' ' || k === 'tab')) e.preventDefault(); if (e.repeat) return; keys[k] = true;
  if (k === 'escape' || k === 'p') { if (G.mode === 'play') pause(); else if (!$('pause').hidden || !$('note').hidden) resume(); else if (!$('journal').hidden) $('jClose').click(); return; } if (k === 'j') { if (G.mode === 'play') journal(); else if (!$('journal').hidden) $('jClose').click(); return; } if (k === 'e' && !$('note').hidden) return resume(); if (k === 'm' && G.mode === 'play') { set.mute = !snd.toggle(); save(); muteLabel(); toast(snd.on ? 'Sound on' : 'Sound off', 1.5); }
  if (G.mode !== 'play') return; if (k === 'e') { if (actions.some(a => a.hold)) holding = true; else trigger('e'); } if (k === 'r') trigger('r') || sit(); if (k === 't') brand(); if (k === 'f') toggleLamp(); if (k === 'c') smoke(); if (k === 'q') shout(); });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (k === 'e') holding = false; }); addEventListener('blur', () => { keysOff(); pause(); }); document.addEventListener('visibilitychange', () => document.hidden && pause());
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
const look = (dx, dy, s) => { if (G.mode !== 'play') return; G.p.yaw -= dx * s * set.sens; G.p.pitch = clamp(G.p.pitch - dy * s * set.sens, -1.25, 1.25); }; const ptr = new Map();
canvas.addEventListener('pointerdown', e => { if (G.mode !== 'play') return; if (e.pointerType === 'mouse') { if (document.pointerLockElement) { if (e.button === 0) { if (actions.some(a => a.hold)) holding = true; else trigger('e'); } return; } lock(); } canvas.setPointerCapture?.(e.pointerId); const stick = e.pointerType !== 'mouse' && e.clientX < innerWidth * .42; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, stick }); if (stick) { const j = $('joy'); j.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`; } });
addEventListener('mousemove', e => { if (document.pointerLockElement) look(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160), .0021); });
canvas.addEventListener('pointermove', e => { const q = ptr.get(e.pointerId); if (!q || document.pointerLockElement) return; if (q.stick) { let x = (e.clientX - q.ox) / 52, y = (e.clientY - q.oy) / 52; const l = hypot(x, y); if (l > 1) { x /= l; y /= l; } move.x = x; move.y = -y; $('nub').style.transform = `translate(${x * 34}px,${y * 34}px)`; } else { look(e.clientX - q.x, e.clientY - q.y, .0046); q.x = e.clientX; q.y = e.clientY; } });
const lift = e => { const q = ptr.get(e.pointerId); if (q?.stick) { move.x = move.y = 0; $('joy').style.opacity = ''; $('joy').style.left = $('joy').style.top = ''; $('nub').style.transform = ''; } ptr.delete(e.pointerId); holding = false; }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
const btn = (id, f) => $(id).onpointerdown = e => { e.preventDefault(); if (G.mode === 'play') f(); }; btn('bLamp', toggleLamp); btn('bSmoke', smoke); btn('bShout', shout); btn('bRun', () => { G.runBtn = !G.runBtn; $('bRun').setAttribute('aria-pressed', G.runBtn); }); btn('bPause', pause);
addEventListener('resize', () => W.resize());

/* ---------- Loop ---------- */
// Automatic picture quality: watch the typical frame time and trade resolution, then shadows, for speed.
const times = []; let fps = 0, scale = 1, goodFor = 0, raises = 0;
function pace(real) {
  times.push(real); if (times.length < 30) return; const mid = times.sort((a, b) => a - b)[15]; times.length = 0; fps = 1 / mid; if (set.quality !== 'auto') return;
  if (mid > .0195) { goodFor = 0; const up = scale; scale = max(.5, scale * (mid > .034 ? .72 : .86)); if (up === scale && autoQ > 0) { autoQ--; scale = .75; W.scale = scale; return applyQ(); } if (up !== scale) { W.scale = scale; W.resize(); } }
  else if (scale < 1 && raises < 4 && ++goodFor > 24) { goodFor = 0; raises++; W.scale = scale = min(1, scale * 1.12); W.resize(); }
}
let gpu = ''; try { const gl = W.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { }
const noGpu = /swiftshader|llvmpipe|software|basic render/i.test(gpu); $('nogpu').hidden = !noGpu; if (noGpu) { autoQ = 0; scale = W.scale = .6; }
let prev = 0, live = true; const frame = now => {
  if (live) requestAnimationFrame(frame); const real = min(.25, (now - prev) / 1000), dt = min(.05, real); prev = now; if (!document.hidden && G.mode !== 'paused') pace(real);
  if (G.mode === 'play') { update(dt); W.stream(-G.p.z); } const still = G.mode === 'paused'; present(still ? 0 : dt); if ((hudT -= dt) < 0 && G.prof && G.mode === 'play') { hudT = .07; hud(); } W.render();
};
W.setQuality(set.quality === 'auto' ? autoQ : +set.quality); menu(); document.fonts?.load?.('700 40px "National Park"').catch(() => { }); $('load').remove();
globalThis.coldBlaze = { G, W, KINDS, update, present, begin, spawn, feed, sit, smoke, brand, shout, hud, keys, journal, get actions() { return actions; }, win, menu, stop() { live = false; }, hold(v) { holding = v; } };
if (!location.hash.includes('still')) requestAnimationFrame(t => { prev = t; frame(t); });

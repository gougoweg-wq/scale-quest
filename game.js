import * as THREE from 'three';
import { initUI, state, t, fmt, sfx, toast, textCanvas, onLang, shake, hitstop, stepFx, popText, qualityGuard, roundEnd } from './common.js';
import { makeRound, weigh, balanced, EPS } from './gen.js';

const GAME = 'scale-quest';
const ROUND = 6; // взвешиваний в раунде
const STR = {
  ru: {
    task: 'Заказ {a} из {b}', sumTask: 'Уравновесь весы: клади гири с прилавка на правую чашу. Нажми на гирю на чаше, чтобы снять её.',
    divTask: 'Сколько весит один ящик справа? Выбери вес и нажми «Взвесить».', eqTask: 'Сколько весит ящик x? Выбери число и нажми «Взвесить».',
    crateW: 'Один ящик', xIs: 'x =', hint: 'Подсказка', next: 'Следующий заказ', results: 'Итоги', weigh: 'Взвесить', balanced: 'Равновесие!',
    of: 'от', heavyR: 'Справа тяжелее: {x} — многовато', heavyL: 'Слева тяжелее: {x} — маловато', pts: 'Очки', combo: 'Серия',
    reveal: 'Ответ: {x}. {why}', tries: 'Попытка {a} из 3',
    divWhy: '{T} делим на {k} ящика: {T} ÷ {k} = {q}', stepD: 'Сними по {d}x с обеих чаш: {a}x{b} = {c}', stepB: 'Сними по {b} с обеих чаш: {a}x = {c}', stepA: '{a}x = {c}, значит x = {c} ÷ {a} = {x}', stepX: 'x = {x}',
  },
  en: {
    task: 'Order {a} of {b}', sumTask: 'Balance the scale: put weights from the counter on the right pan. Tap a weight on the pan to take it off.',
    divTask: 'How heavy is one crate on the right? Pick a weight and press “Weigh”.', eqTask: 'How heavy is box x? Pick a number and press “Weigh”.',
    crateW: 'One crate', xIs: 'x =', hint: 'Hint', next: 'Next order', results: 'Results', weigh: 'Weigh', balanced: 'Balanced!',
    of: 'of', heavyR: 'Right is heavier: {x} is too much', heavyL: 'Left is heavier: {x} is too little', pts: 'Score', combo: 'Streak',
    reveal: 'Answer: {x}. {why}', tries: 'Try {a} of 3',
    divWhy: '{T} split into {k} crates: {T} ÷ {k} = {q}', stepD: 'Take {d}x off both pans: {a}x{b} = {c}', stepB: 'Take {b} off both pans: {a}x = {c}', stepA: '{a}x = {c}, so x = {c} ÷ {a} = {x}', stepX: 'x = {x}',
  },
};
const DISP = 'Playfair, Georgia, serif';

// ---------- сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3b2a1d);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
const CAM = new THREE.Vector3();
function frame() {
  camera.aspect = innerWidth / innerHeight;
  const far = camera.aspect < 1.4 ? 13.5 + (1.4 - camera.aspect) * 9 : 12;
  CAM.set(0, 5.8, far); camera.position.copy(CAM); camera.lookAt(0, 2.4, 0); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
frame(); addEventListener('resize', frame);

const key = new THREE.DirectionalLight(0xffe7c4, 2.2);
key.position.set(4, 10, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4, near: 1, far: 30 });
scene.add(key, new THREE.AmbientLight(0xffe2c0, 0.25));
const quality = qualityGuard(renderer, () => { key.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); });

let loaded = 0; const NEED = 4;
const done = () => { loaded++; };
const tl = new THREE.TextureLoader();
tl.load('assets/studio.jpg', tx => { tx.mapping = THREE.EquirectangularReflectionMapping; tx.colorSpace = THREE.SRGBColorSpace; scene.environment = tx; scene.environmentIntensity = 0.9; done(); });
const woodMap = tl.load('assets/wood_table_001_Diffuse.jpg', done); woodMap.colorSpace = THREE.SRGBColorSpace;
const woodNor = tl.load('assets/wood_table_001_nor_gl.jpg', done);
for (const tx of [woodMap, woodNor]) { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 1.5); tx.anisotropy = 4; }
Promise.all([document.fonts.load(`900 40px ${DISP}`, 'x0123456789/%от'), document.fonts.load(`900 40px ${DISP}`, 'of')]).then(done, done);
const table = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 8), new THREE.MeshStandardMaterial({ map: woodMap, normalMap: woodNor, roughness: 0.55 }));
table.position.set(0, -0.25, 0.6); table.receiveShadow = true; scene.add(table);
// стена лавки: обои в полоску и деревянная панель (рисуем сами)
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#5b4030'; g.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 32) { g.fillStyle = '#634634'; g.fillRect(x, 0, 14, 170); g.fillStyle = '#4f372a'; g.fillRect(x + 14, 0, 2, 170); }
  g.fillStyle = '#3a271b'; g.fillRect(0, 170, 512, 86);
  g.fillStyle = '#2a1c13'; g.fillRect(0, 166, 512, 8);
  for (let x = 0; x < 512; x += 128) { g.strokeStyle = '#2a1c13'; g.lineWidth = 3; g.strokeRect(x + 12, 186, 104, 56); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; tx.repeat.set(3, 1);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(36, 12), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 }));
  wall.position.set(0, 4.5, -3.6); wall.receiveShadow = true; scene.add(wall);
}

// весы (латунь)
const brass = new THREE.MeshStandardMaterial({ color: 0xc99a3a, metalness: 1, roughness: 0.3 });
const darkWood = new THREE.MeshStandardMaterial({ map: woodMap, color: 0x5a3a22, roughness: 0.5 });
const PIV = new THREE.Vector3(0, 4.3, -0.6), ARM = 3.3, HANG = 2.15;
const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.25, 0.35, 40), darkWood); base.position.set(0, 0.175, PIV.z); base.castShadow = true; scene.add(base);
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, PIV.y - 0.3, 24), brass); pillar.position.set(0, (PIV.y + 0.3) / 2, PIV.z); pillar.castShadow = true; scene.add(pillar);
const beam = new THREE.Group(); beam.position.copy(PIV); scene.add(beam);
const bar = new THREE.Mesh(new THREE.BoxGeometry(ARM * 2 + 0.3, 0.16, 0.22), brass); bar.castShadow = true; beam.add(bar);
const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), brass); beam.add(cap);
const needle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.1, 12), new THREE.MeshStandardMaterial({ color: 0x9b1c1c, metalness: 0.4, roughness: 0.4 }));
needle.position.y = 0.6; beam.add(needle);
// шкала над стрелкой
{
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#f2e8d0'; g.beginPath(); g.moveTo(8, 88); g.arc(128, 160, 150, Math.PI * 1.22, Math.PI * 1.78); g.lineTo(248, 88); g.closePath(); g.fill();
  g.strokeStyle = '#2b1d12'; g.lineWidth = 3; for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.09; g.beginPath(); g.moveTo(128 + Math.cos(a) * 120, 160 + Math.sin(a) * 120); g.lineTo(128 + Math.cos(a) * (i ? 135 : 148), 160 + Math.sin(a) * (i ? 135 : 148)); g.stroke(); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), new THREE.MeshBasicMaterial({ map: tx, transparent: true }));
  dial.position.set(PIV.x, PIV.y + 1.05, PIV.z - 0.05); scene.add(dial);
}
for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), brass); k.position.x = s * ARM; beam.add(k); }

function makePan() {
  const g = new THREE.Group();
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.15, 0.14, 48), brass); dish.castShadow = true; dish.receiveShadow = true; g.add(dish);
  const chains = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), brass);
    c.userData.off = new THREE.Vector3(Math.cos(a) * 1.25, 0.07, Math.sin(a) * 1.25);
    scene.add(c); chains.push(c);
  }
  scene.add(g);
  return { g, chains, top: new THREE.Vector3() };
}
const pans = [makePan(), makePan()];

// ---------- предметы ----------
const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.85, roughness: 0.38 });
const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.95, roughness: 0.22 });
const crateMats = {};
function crateMat(tint) { return crateMats[tint] ||= new THREE.MeshStandardMaterial({ map: woodMap, color: tint, roughness: 0.7 }); }
const TAG = { bg: '#f2e8d0', fg: '#2b1d12', border: '#2b1d12' };
function labelSprite(text, { bg = TAG.bg, fg = TAG.fg, border = TAG.border, w = 1.25, sub = null } = {}) {
  const c = textCanvas(sub ? [text, sub] : text, { w: 384, h: sub ? 256 : 192, bg, fg, stroke: null, size: 124, border, radius: 10, font: DISP });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false }));
  s.scale.set(w, w * c.height / c.width, 1); s.renderOrder = 5;
  s.userData.aspect = c.height / c.width;
  return s;
}
function weightMesh(v, big = false, gold = false) {
  const g = new THREE.Group();
  const r = big ? 0.48 : 0.2 + Math.min(0.2, Math.log10(Math.abs(v) + 1) * 0.09), h = big ? 0.7 : 0.38 + r * 0.6;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, 32), gold ? brass : (big ? steel : iron)); body.position.y = h / 2; body.castShadow = true; g.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.3, 0.12, 16), gold ? brass : iron); neck.position.y = h + 0.06; g.add(neck);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 16, 12), gold ? brass : iron); knob.position.y = h + 0.18; g.add(knob);
  g.userData.h = h + 0.3; g.userData.r = r;
  return g;
}
function crateMesh(tint, size) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), crateMat(tint));
  box.position.y = size / 2; box.castShadow = true; box.receiveShadow = true; g.add(box);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: 0x3b2412 }));
  edge.position.y = size / 2; g.add(edge);
  g.userData.h = size; g.userData.r = size / 2; g.userData.face = size;
  return g;
}
function makeItem(it) {
  let m;
  if (it.type === 'block') m = weightMesh(it.v, true, !Number.isInteger(it.v));
  else if (it.type === 'weight') m = weightMesh(it.v, false, !Number.isInteger(it.v));
  else if (it.type === 'crate') m = crateMesh(0xffe2b8, it.sub ? 1.0 : 0.6);
  else if (it.type === 'ucrate') m = crateMesh(0xfff1cf, 0.6);
  else if (it.type === 'xbox') m = crateMesh(0xd98a6a, 0.6);
  else if (it.type === 'balloon') {
    m = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0xb3241e, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 }));
    ball.scale.y = 1.15; ball.position.y = 2.3; ball.castShadow = true; m.add(ball);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.7, 4), new THREE.MeshBasicMaterial({ color: 0xeeeeee })); str.position.y = 0.85; m.add(str);
    m.userData.h = 2.9; m.userData.r = 0; m.userData.ball = ball;
  }
  m.userData.item = it;
  m.userData.slot = new THREE.Vector3(); m.userData.pan = -1;
  setLabel(m);
  scene.add(m);
  return m;
}
function itemText(it) {
  if (it.type === 'ucrate') return it.label;
  if (it.sub) return [it.label, `${t('of')} ${it.sub}`];
  return it.label;
}
function setLabel(m) {
  const it = m.userData.item;
  if (m.userData.label) { m.remove(m.userData.label); m.userData.label.material.map.dispose(); m.userData.label.material.dispose(); }
  const txt = itemText(it);
  if (m.userData.face) { // надпись на передней грани ящика
    const f = m.userData.face;
    const red = it.type === 'xbox';
    const c = textCanvas(Array.isArray(txt) ? txt : String(txt), { w: 256, h: 256, bg: red ? '#a3302a' : '#f2e8d0', fg: red ? '#f2e8d0' : '#2b1d12', stroke: null, size: Array.isArray(txt) ? 100 : 140, radius: 14, font: DISP });
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(f * 0.86, f * 0.86), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
    pl.position.set(0, f / 2, f / 2 + 0.005);
    m.add(pl); m.userData.label = pl; return;
  }
  const st = it.type === 'balloon' ? { fg: '#a3302a' } : it.type === 'block' ? { bg: '#2b1d12', fg: '#f2e8d0', border: '#b8862b' } : {};
  const s = labelSprite(Array.isArray(txt) ? txt[0] : txt, { ...st, sub: Array.isArray(txt) ? txt[1] : null, w: Array.isArray(txt) ? 1.3 : 1.05 });
  s.position.y = it.type === 'balloon' ? 2.35 : m.userData.h + 0.3;
  if (it.type === 'balloon') s.position.z = 0.6;
  m.add(s); m.userData.label = s;
}

// ---------- состояние ----------
let rd = null, leftM = [], rightM = [], shelfM = [], sel = [], x = 1, checked = null, theta = 0, omega = 0, solved = false, hintT = 0, hintIdx = -1;
let order = 0, good = 0, score = 0, combo = 0, hints = 0, takebacks = 0, attempts = 0, revealed = false, msg = '', msgWarn = false, typed = '';
const hud = { root: q('#hud'), task: q('#task'), score: q('#score'), ctrl: q('#ctrl') };
function q(s) { return document.querySelector(s); }

function clearRound() {
  for (const m of [...leftM, ...rightM, ...shelfM]) { scene.remove(m); m.userData.label?.material.map.dispose(); }
  leftM = []; rightM = []; shelfM = [];
}
function newRound() {
  clearRound();
  order++;
  rd = makeRound(state.topic, state.diff, Math.random, order <= 2 ? 0 : order >= ROUND - 1 ? 2 : 1);
  sel = []; x = 1; checked = null; solved = false; hintIdx = -1; hints = 0; takebacks = 0; attempts = 0; revealed = false; msg = ''; typed = '';
  leftM = rd.left.map(makeItem);
  rightM = (rd.right || []).map(makeItem);
  if (rd.mode === 'sum') shelfM = rd.shelf.map((w, i) => { const m = makeItem({ type: 'weight', v: w.v, label: w.label }); m.userData.shelf = i; return m; });
  updateUnknownLabels();
  updPans(); arrange(); place(1);
  renderHUD();
}
function updateUnknownLabels() {
  for (const m of rightM) if (m.userData.item.type === 'ucrate') { m.userData.item.label = checked === null ? '?' : String(checked); setLabel(m); }
}

// раскладка на чаше: ящики стопками, гири столбиками; смещения считаем один раз при изменении
function panSlots(list) {
  const crates = list.filter(m => m.userData.face), others = list.filter(m => !m.userData.face);
  const cols = [];
  const stackH = crates.length > 6 ? 3 : 2;
  for (let i = 0; i < crates.length; i += stackH) cols.push(crates.slice(i, i + stackH));
  for (const o of others) cols.push([o]);
  const rows = cols.length > 4 ? 2 : 1, perRow = Math.ceil(cols.length / rows);
  cols.forEach((col, ci) => {
    const r = Math.floor(ci / perRow), c = ci % perRow, inRow = Math.min(perRow, cols.length - r * perRow);
    const sp = inRow > 3 ? 0.66 : 0.78;
    let y = 0;
    for (const m of col) { m.userData.slot.set((c - (inRow - 1) / 2) * sp, y, rows === 1 ? 0 : (r - 0.5) * 0.75); y += m.userData.h; }
  });
}
function arrange() {
  const side = (list, pi) => {
    const solid = list.filter(m => m.userData.item.type !== 'balloon');
    panSlots(solid); for (const m of solid) m.userData.pan = pi;
    for (const m of list) if (m.userData.item.type === 'balloon') { m.userData.slot.set(0.9, 0, 0.5); m.userData.pan = pi; }
  };
  side(leftM, 0);
  side([...rightM, ...sel.map(i => shelfM[i])], 1);
  const n = shelfM.length, sp = Math.min(1.25, 11 / Math.max(1, n));
  shelfM.forEach((m, i) => { if (!sel.includes(i)) { m.userData.pan = -1; m.userData.slot.set((i - (n - 1) / 2) * sp, 0, 3.1); } });
}
const tgt = new THREE.Vector3();
function place(k) {
  for (const list of [leftM, rightM, shelfM]) for (const m of list) {
    const u = m.userData;
    if (u.pan >= 0) tgt.copy(pans[u.pan].top).add(u.slot); else tgt.copy(u.slot);
    const far = m.position.distanceTo(tgt);
    m.position.lerp(tgt, far > 0.02 ? k : 1);
    if (far > 0.3 && k < 1) m.position.y += Math.min(0.6, far * 0.25) * k;
    if (u.landing && far < 0.06) { // гиря легла на чашу: толчок коромысла и стук
      u.landing = false;
      omega += (u.pan === 1 ? 1 : -1) * 0.5 * (u.pan >= 0 ? 1 : 0);
      sfx('thud'); shake(0.12);
    }
  }
}

function weights() { return weigh(rd, sel, checked === null ? 0 : checked); }
function eqParts() { // a·x + b = d·x + c
  return { a: rd.L.x, b: rd.L.c, d: rd.Rt.x, c: rd.Rt.c };
}
function why(full) {
  if (rd.unknown === 'crate') return fmt(t('divWhy'), { T: rd.L.c, k: rd.Rt.x, q: rd.answer });
  const { a, b, d, c } = eqParts(); const steps = [];
  let A = a, B = b, C = c;
  if (d) { A = a - d; steps.push(fmt(t('stepD'), { d, a: A === 1 ? '' : A, b: B ? ' + ' + B : '', c: C })); }
  if (B) { C = C - B; steps.push(fmt(t('stepB'), { b: B, a: A === 1 ? '' : A, c: C })); }
  steps.push(A === 1 ? fmt(t('stepX'), { x: C }) : fmt(t('stepA'), { a: A, c: C, x: C / A }));
  return full ? steps.join(' → ') : steps[0];
}
function renderHUD() {
  if (!rd) return;
  const task = rd.mode === 'sum' ? t('sumTask') : rd.unknown === 'crate' ? t('divTask') : t('eqTask');
  hud.task.innerHTML = `<small>${fmt(t('task'), { a: order, b: ROUND })} · ${t(state.topic)} · ${t(state.diff)}</small>${task}`;
  hud.score.innerHTML = `${t('pts')} <b>${score}</b>${combo > 1 ? ` · ${t('combo')} ×${combo}` : ''}`;
  if (solved) {
    const last = order >= ROUND;
    hud.ctrl.innerHTML = `<div class="msg paper"><b>${revealed ? '' : t('balanced')}</b> ${summary()}</div><button class="stampbtn" id="bNext" type="button">${last ? t('results') : t('next')}</button>`;
    q('#bNext').onclick = nextOrder;
  } else if (rd.mode === 'sum') {
    hud.ctrl.innerHTML = `<button class="plain" id="bHint" type="button">${t('hint')}</button>`;
    q('#bHint').onclick = hint;
  } else {
    hud.ctrl.innerHTML = (msg ? `<div class="msg paper ${msgWarn ? 'warn' : ''}">${msg}</div>` : '') +
      `<div class="step paper"><b>${rd.unknown === 'crate' ? t('crateW') : t('xIs')}</b><button class="knob" id="bMinus" type="button" aria-label="−">−</button><span class="val">${typed || x}</span><button class="knob" id="bPlus" type="button" aria-label="+">+</button></div>` +
      `<button class="stampbtn" id="bCheck" type="button">${t('weigh')}</button>`;
    q('#bMinus').onclick = () => setX(x - 1);
    q('#bPlus').onclick = () => setX(x + 1);
    q('#bCheck').onclick = check;
  }
}
function summary() {
  if (rd.mode === 'sum') {
    const L = rd.left.map(it => it.type === 'balloon' ? '− ' + it.label.slice(1) : it.sub ? `${it.label} ${t('of')} ${it.sub}` : it.label);
    const left = rd.left[0].type === 'crate' && !rd.left[0].sub ? `${rd.left.length} × ${rd.left[0].label}` : L.join(' ');
    return `${left} = ${sel.map(i => rd.shelf[i].label).join(' + ')}`;
  }
  return why(true);
}
function setX(v) {
  if (solved || state.paused) return;
  typed = '';
  x = Math.max(0, Math.min(rd.max, v)); sfx('tick');
  renderHUD();
}
function check() {
  if (solved || state.paused || !rd || rd.mode === 'sum') return;
  if (typed) { x = Math.max(0, Math.min(rd.max, +typed)); typed = ''; }
  attempts++; checked = x; updateUnknownLabels();
  sfx('thud'); shake(0.15); omega += 0.8 * Math.sign(Math.random() - 0.5);
  const w = weights();
  if (balanced(w)) { msg = ''; renderHUD(); return; } // засчитаем, когда весы успокоятся
  const right = w.R > w.L;
  msg = fmt(t(right ? 'heavyR' : 'heavyL'), { x });
  msgWarn = true;
  if (attempts === 2) msg += '. ' + why(false);
  if (attempts >= 3) { // показываем ответ и рассуждение
    revealed = true; x = rd.answer; checked = rd.answer; updateUnknownLabels();
    msg = fmt(t('reveal'), { x: rd.answer, why: why(true) });
  }
  renderHUD();
}
function hint() {
  if (solved) return;
  sfx('click'); hints++;
  const wrong = sel.find(i => !rd.shelf[i].sol);
  const need = rd.shelf.findIndex((w, i) => w.sol && !sel.includes(i));
  hintIdx = wrong !== undefined && weights().R > weights().L - EPS ? wrong : need >= 0 ? need : wrong ?? -1;
  hintT = 2.5;
}
function toggle(i) {
  if (solved || state.paused) return;
  const k = sel.indexOf(i);
  if (k >= 0) { sel.splice(k, 1); takebacks++; } else sel.push(i);
  shelfM[i].userData.landing = true;
  arrange(); sfx('pop');
}
const sv = new THREE.Vector3();
function onSolved() {
  solved = true;
  const ok = rd.mode === 'sum' ? hints === 0 && takebacks <= 2 : !revealed && attempts <= 2;
  if (ok) { good++; combo++; } else combo = 0;
  const pts = ok ? 50 + 50 * combo : 20;
  score += pts;
  if (!revealed) { sfx('win'); burst(); hitstop(150); shake(0.3); toast(t('balanced'), 1300); }
  cap.getWorldPosition(sv).project(camera);
  popText((sv.x + 1) / 2 * innerWidth, (1 - sv.y) / 2 * innerHeight - 30, '+' + pts, ok ? 'big' : '');
  renderHUD();
}
function nextOrder() {
  if (!solved) return;
  sfx('click');
  if (order >= ROUND) {
    const stars = good === ROUND ? 3 : good >= ROUND - 2 ? 2 : good > 0 ? 1 : 0;
    const total = ROUND;
    order = 0; clearRound(); rd = null; hud.ctrl.innerHTML = '';
    roundEnd({ correct: good, total, score, stars });
    return;
  }
  newRound();
}

// клики по гирям
const ray = new THREE.Raycaster(), mv = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', e => {
  if (!state.inGame || state.paused || !rd || rd.mode !== 'sum') return;
  mv.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mv, camera);
  const hits = ray.intersectObjects(shelfM, true);
  if (!hits.length) return;
  let o = hits[0].object; while (o && o.userData.shelf === undefined) o = o.parent;
  if (o) toggle(o.userData.shelf);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (!rd || rd.mode !== 'sum') return;
  mv.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mv, camera);
  renderer.domElement.style.cursor = ray.intersectObjects(shelfM, true).length ? 'pointer' : 'default';
});
addEventListener('keydown', e => {
  if (!state.inGame || state.paused || !rd) return;
  if (e.target && e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  if (solved && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nextOrder(); return; }
  if (rd.mode !== 'unknown' || solved) return;
  if (/^[0-9]$/.test(e.key)) { typed = (typed + e.key).slice(-2); sfx('tick'); renderHUD(); }
  else if (e.key === 'Backspace') { typed = typed.slice(0, -1); renderHUD(); }
  else if (e.key === 'ArrowRight' || e.key === '+' || e.key === '=' || e.key === 'ArrowUp') setX((typed ? +typed : x) + 1);
  else if (e.key === 'ArrowLeft' || e.key === '-' || e.key === 'ArrowDown') setX((typed ? +typed : x) - 1);
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); check(); }
});

// бумажное конфетти
const CONF = 120;
const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 0.18), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
conf.frustumCulled = false; scene.add(conf);
const cp = Array.from({ length: CONF }, (_, i) => { conf.setColorAt(i, new THREE.Color(['#f2e8d0', '#a3302a', '#c99a3a', '#e8dabb'][i % 4])); return { p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0, r: Math.random() * 6 }; });
const dmy = new THREE.Object3D();
let confLive = false;
function burst() { for (const c of cp) { c.p.set(0, 5, -0.4); c.v.set((Math.random() - .5) * 7, 3 + Math.random() * 5, (Math.random() - .5) * 4); c.life = 2.5; } confLive = true; }
function updConf(dt) {
  if (!confLive) return;
  let any = false;
  for (let i = 0; i < CONF; i++) {
    const c = cp[i];
    if (c.life > 0) { any = true; c.life -= dt; c.v.y -= 8 * dt; c.v.x *= 0.98; c.p.addScaledVector(c.v, dt); c.r += dt * 6; } else c.p.y = -9;
    dmy.position.copy(c.p); dmy.rotation.set(c.r, c.r * 0.7, 0); dmy.updateMatrix(); conf.setMatrixAt(i, dmy.matrix);
  }
  conf.instanceMatrix.needsUpdate = true; confLive = any;
}

onLang(() => { for (const m of [...leftM, ...rightM, ...shelfM]) setLabel(m); renderHUD(); });

initUI({
  id: GAME,
  str: STR,
  kicker: { ru: 'Лавка весовщика', en: 'The weigh-house' },
  title: { ru: 'Весы', en: 'Balance Quest' },
  sub: { ru: 'В лавку приходят заказы: груз слева, а ты подбираешь гири справа. Математика спрятана в гирях, ящиках и шарике.', en: 'Orders arrive at the shop: the load is on the left, you pick weights for the right. The maths hides in weights, crates and a balloon.' },
  how: {
    ru: ['Слева груз: гиря, ящики, «3/4 от 20», «25% от 80» или ящики x', 'Шарик тянет вверх — он вычитает свой вес', 'Нажимай на гири на прилавке, чтобы класть их на правую чашу', 'Для деления и уравнений выбери число (кнопки или цифры) и нажми «Взвесить» — три попытки', 'Шесть заказов в раунде, времени не считаем. Пауза — P или Esc'],
    en: ['The left pan holds a load: a weight, crates, “3/4 of 20”, “25% of 80” or x boxes', 'The balloon pulls up — it subtracts its weight', 'Tap weights on the counter to put them on the right pan', 'For division and equations pick a number (buttons or digits) and press “Weigh” — three tries', 'Six orders per round, no timer. Pause — P or Esc'],
  },
  resultTitle: { ru: ['Весы ещё качаются', 'Неплохая смена', 'Мастер весов', 'Главный весовщик'], en: ['Still wobbling', 'A decent shift', 'Scale master', 'Head of the weigh-house'] },
  ready: () => loaded >= NEED,
  progress: () => loaded / NEED,
  onStart: () => { order = 0; good = 0; score = 0; combo = 0; hud.root.hidden = false; newRound(); },
  onMenu: () => { hud.root.hidden = true; clearRound(); rd = null; },
});

// ---------- цикл ----------
const clock = new THREE.Clock();
const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), end = new THREE.Vector3(), a = new THREE.Vector3(), d = new THREE.Vector3();
function updPans() {
  for (let i = 0; i < 2; i++) {
    end.set(i ? ARM : -ARM, 0, 0).applyAxisAngle(Z, -theta).add(PIV);
    const P = pans[i]; P.g.position.set(end.x, end.y - HANG, end.z); P.top.copy(P.g.position); P.top.y += 0.07;
    for (const c of P.chains) {
      a.copy(P.g.position).add(c.userData.off);
      c.position.copy(a).add(end).multiplyScalar(0.5); c.scale.y = a.distanceTo(end);
      c.quaternion.setFromUnitVectors(UP, d.copy(end).sub(a).normalize());
    }
  }
}
function tick() {
  requestAnimationFrame(tick);
  const raw = Math.min(clock.getDelta(), 0.1);
  quality(raw);
  const live = state.inGame && !state.paused && rd;
  const dt = live ? stepFx(raw, camera, CAM) : 0;
  if (live) {
    const w = weights();
    const diff = w.R - w.L, big = Math.max(Math.abs(w.L), Math.abs(w.R), 1e-6);
    const locked = rd.mode === 'unknown' && checked === null;
    const goal = locked || Math.abs(diff) < EPS ? 0 : Math.sign(diff) * Math.max(0.07, Math.min(0.3, Math.abs(diff) / big * 0.6));
    omega += ((goal - theta) * 30 - omega * 5) * dt;
    theta += omega * dt;
    if (!solved && !locked && balanced(w) && Math.abs(theta) < 0.01 && Math.abs(omega) < 0.05 && (rd.mode === 'unknown' || sel.length)) onSolved();
    if (hintT > 0) hintT -= dt;
  }
  beam.rotation.z = -theta;
  updPans();
  if (rd) {
    place(Math.min(1, (live ? dt : raw) * 9));
    const now = performance.now();
    shelfM.forEach((m, i) => {
      const s = hintT > 0 && i === hintIdx ? 1 + Math.sin(now / 120) * 0.12 + 0.1 : 1;
      m.scale.setScalar(s);
      const lb = m.userData.label, ww = sel.includes(i) ? 0.72 : 1.05;
      lb.scale.set(ww, ww * lb.userData.aspect, 1);
    });
    for (const m of leftM) if (m.userData.ball) m.userData.ball.position.x = Math.sin(now / 700) * 0.08;
  }
  updConf(dt);
  renderer.render(scene, camera);
}
tick();
window.__game = { get rd() { return rd; }, get solved() { return solved; }, toggle, setX, check, nextOrder, get order() { return order; }, get good() { return good; }, newRound };

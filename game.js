import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { initUI, state, t, sfx, textCanvas, onLang, menuReady } from './common.js';
import { makeRound, weigh, balanced, EPS } from './gen.js';

const STR = {
  ru: {
    task: 'Задание', sumTask: 'Уравновесь весы: клади гири с полки на правую чашу. Клик по гире на чаше — вернуть.',
    divTask: 'Сколько весит один ящик справа? Подбирай вес — весы подскажут.', eqTask: 'Найди, сколько весит ящик x. Подбирай, пока весы не выровняются.',
    crateW: 'Один ящик', xIs: 'x =', hint: '💡 Подсказка', next: 'Дальше ▶', balanced: '⚖️ Равновесие!', score: 'Равновесий: {a}',
    of: 'от', heavyR: 'Справа тяжелее', heavyL: 'Слева тяжелее',
  },
  en: {
    task: 'Task', sumTask: 'Balance the scale: put weights from the shelf on the right pan. Click a weight on the pan to take it back.',
    divTask: 'How heavy is one crate on the right? Try weights — the scale will tell you.', eqTask: 'Find how heavy box x is. Keep trying until the scale is level.',
    crateW: 'One crate', xIs: 'x =', hint: '💡 Hint', next: 'Next ▶', balanced: '⚖️ Balanced!', score: 'Balanced: {a}',
    of: 'of', heavyR: 'Right is heavier', heavyL: 'Left is heavier',
  },
};
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

// ---------- сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
function frame() {
  camera.aspect = innerWidth / innerHeight;
  const far = camera.aspect < 1.4 ? 13.5 + (1.4 - camera.aspect) * 9 : 12;
  camera.position.set(0, 5.8, far); camera.lookAt(0, 2.4, 0); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
frame(); addEventListener('resize', frame);

const key = new THREE.DirectionalLight(0xfff0dd, 2.0);
key.position.set(4, 10, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4, near: 1, far: 30 });
scene.add(key, new THREE.AmbientLight(0xffffff, 0.15));

let loaded = 0; const NEED = 3;
const done = () => { if (++loaded === NEED) menuReady(); };
new RGBELoader().load('assets/brown_photostudio_02.hdr', hdr => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr; scene.background = hdr; scene.backgroundBlurriness = 0.35; scene.backgroundIntensity = 0.6;
  done();
});
const tl = new THREE.TextureLoader();
const woodMap = tl.load('assets/wood_table_001_Diffuse.jpg', done); woodMap.colorSpace = THREE.SRGBColorSpace;
const woodNor = tl.load('assets/wood_table_001_nor_gl.jpg', done);
for (const tx of [woodMap, woodNor]) { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 1.5); tx.anisotropy = 4; }
const table = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 8), new THREE.MeshStandardMaterial({ map: woodMap, normalMap: woodNor, roughness: 0.55 }));
table.position.set(0, -0.25, 0.6); table.receiveShadow = true; scene.add(table);

// весы (латунь)
const brass = new THREE.MeshStandardMaterial({ color: 0xd4a648, metalness: 1, roughness: 0.28 });
const darkWood = new THREE.MeshStandardMaterial({ map: woodMap, color: 0x5a3a22, roughness: 0.5 });
const PIV = new THREE.Vector3(0, 4.3, -0.6), ARM = 3.3, HANG = 2.15;
const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.25, 0.35, 40), darkWood); base.position.set(0, 0.175, PIV.z); base.castShadow = true; scene.add(base);
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, PIV.y - 0.3, 24), brass); pillar.position.set(0, (PIV.y + 0.3) / 2, PIV.z); pillar.castShadow = true; scene.add(pillar);
const beam = new THREE.Group(); beam.position.copy(PIV); scene.add(beam);
const bar = new THREE.Mesh(new THREE.BoxGeometry(ARM * 2 + 0.3, 0.16, 0.22), brass); bar.castShadow = true; beam.add(bar);
const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), brass); beam.add(cap);
const needle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.1, 12), new THREE.MeshStandardMaterial({ color: 0x9b1c1c, metalness: 0.4, roughness: 0.4 }));
needle.position.y = 0.6; beam.add(needle);
const mark = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.05), brass); mark.position.set(PIV.x, PIV.y + 1.3, PIV.z); scene.add(mark);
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
  return { g, chains };
}
const pans = [makePan(), makePan()];

// ---------- предметы ----------
const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.85, roughness: 0.38 });
const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.95, roughness: 0.22 });
const crateMats = {};
function crateMat(tint) {
  return crateMats[tint] ||= new THREE.MeshStandardMaterial({ map: woodMap, color: tint, roughness: 0.7 });
}
function labelSprite(text, { bg = '#ffffffee', fg = '#111', border = null, w = 1.25, sub = null } = {}) {
  const c = textCanvas(sub ? [text, sub] : text, { w: 384, h: sub ? 256 : 192, bg, fg, stroke: null, size: 120, border });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false }));
  s.scale.set(w, w * c.height / c.width, 1); s.renderOrder = 5;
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
  else if (it.type === 'xbox') m = crateMesh(0xb48cff, 0.6);
  else if (it.type === 'balloon') {
    m = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0xe8283a, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 }));
    ball.scale.y = 1.15; ball.position.y = 2.3; ball.castShadow = true; m.add(ball);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.7, 4), new THREE.MeshBasicMaterial({ color: 0xeeeeee })); str.position.y = 0.85; m.add(str);
    m.userData.h = 2.9; m.userData.r = 0; m.userData.ball = ball;
  }
  m.userData.item = it;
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
  if (m.userData.label) { m.remove(m.userData.label); m.userData.label.material.map.dispose(); }
  const txt = itemText(it);
  if (m.userData.face) { // надпись на передней грани ящика
    const f = m.userData.face;
    const c = textCanvas(Array.isArray(txt) ? txt : String(txt), { w: 256, h: 256, bg: it.type === 'xbox' ? '#5b2fc4' : '#fff8ea', fg: it.type === 'xbox' ? '#fff' : '#2a1a0c', stroke: null, size: Array.isArray(txt) ? 96 : 130, radius: 18 });
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(f * 0.86, f * 0.86), new THREE.MeshBasicMaterial({ map: tx }));
    pl.position.set(0, f / 2, f / 2 + 0.005); pl.material.toneMapped = false;
    m.add(pl); m.userData.label = pl; return;
  }
  const st = it.type === 'balloon' ? { bg: '#ffffffee', fg: '#c01526' } : it.type === 'xbox' ? { bg: '#6d3fd6ee', fg: '#fff' } : it.type === 'block' ? { bg: '#ffc531f2', fg: '#1b1406' } : it.type === 'ucrate' ? { bg: '#1f2a3cee', fg: '#ffe36b' } : {};
  const s = labelSprite(Array.isArray(txt) ? txt[0] : txt, { ...st, sub: Array.isArray(txt) ? txt[1] : null, w: Array.isArray(txt) ? 1.3 : 1.05 });
  s.position.y = it.type === 'balloon' ? 2.35 : m.userData.h + 0.3;
  if (it.type === 'balloon') s.position.z = 0.6;
  m.add(s); m.userData.label = s;
}

// ---------- состояние раунда ----------
let rd = null, leftM = [], rightM = [], shelfM = [], sel = [], x = 1, theta = 0, omega = 0, solved = false, solvedCount = 0, hintT = 0, hintIdx = -1;
const hud = { root: q('#hud'), task: q('#task'), score: q('#score'), ctrl: q('#ctrl') };
function q(s) { return document.querySelector(s); }

function clearRound() {
  for (const m of [...leftM, ...rightM, ...shelfM]) { scene.remove(m); m.userData.label?.material.map.dispose(); }
  leftM = []; rightM = []; shelfM = [];
}
function newRound() {
  clearRound();
  rd = makeRound(state.topic, state.diff);
  sel = []; x = 1; solved = false; hintIdx = -1;
  leftM = rd.left.map(makeItem);
  rightM = (rd.right || []).map(makeItem);
  if (rd.mode === 'sum') shelfM = rd.shelf.map((w, i) => { const m = makeItem({ type: 'weight', v: w.v, label: w.label }); m.userData.shelf = i; return m; });
  updateUnknownLabels();
  // начальная раскладка без анимации
  layout(true);
  renderHUD();
}
function updateUnknownLabels() {
  for (const m of rightM) if (m.userData.item.type === 'ucrate') { m.userData.item.label = String(x); setLabel(m); }
}

// раскладка на чаше: ящики стопками (видна передняя грань каждого), гири — отдельными столбиками
function panSlots(list) {
  const crates = list.filter(m => m.userData.face), others = list.filter(m => !m.userData.face);
  const cols = [];
  const stackH = crates.length > 6 ? 3 : 2;
  for (let i = 0; i < crates.length; i += stackH) cols.push(crates.slice(i, i + stackH));
  for (const o of others) cols.push([o]);
  const rows = cols.length > 4 ? 2 : 1, perRow = Math.ceil(cols.length / rows);
  const out = new Map();
  cols.forEach((col, ci) => {
    const r = Math.floor(ci / perRow), c = ci % perRow, inRow = Math.min(perRow, cols.length - r * perRow);
    const sp = inRow > 3 ? 0.66 : 0.78;
    let y = 0;
    for (const m of col) { out.set(m, new THREE.Vector3((c - (inRow - 1) / 2) * sp, y, rows === 1 ? 0 : (r - 0.5) * 0.75)); y += m.userData.h; }
  });
  return out;
}
const tmp = new THREE.Vector3();
function panTop(i) { return pans[i].g.position.clone().add(tmp.set(0, 0.07, 0)); }
function layout(snap = false, dt = 0) {
  const k = snap ? 1 : Math.min(1, dt * 9);
  const place = (list, pi) => {
    const solid = list.filter(m => m.userData.item.type !== 'balloon');
    const sl = panSlots(solid), top = panTop(pi);
    solid.forEach(m => { m.userData.target = top.clone().add(sl.get(m)); });
    list.filter(m => m.userData.item.type === 'balloon').forEach(m => { m.userData.target = top.clone().add(new THREE.Vector3(0.9, 0, 0.5)); });
  };
  place(leftM, 0);
  const onRight = [...rightM, ...sel.map(i => shelfM[i])];
  place(onRight, 1);
  const free = shelfM.filter(m => !sel.includes(m.userData.shelf));
  const n = shelfM.length, sp = Math.min(1.25, 11 / Math.max(1, n));
  shelfM.forEach((m, i) => { if (!sel.includes(i)) m.userData.target = new THREE.Vector3((i - (n - 1) / 2) * sp, 0, 3.1); });
  for (const m of [...leftM, ...onRight, ...free]) {
    const tg = m.userData.target; if (!tg) continue;
    const far = m.position.distanceTo(tg);
    m.position.lerp(tg, far > 0.02 ? k : 1);
    if (far > 0.3 && !snap) m.position.y += Math.min(0.6, far * 0.25) * k; // небольшая дуга при переносе
  }
}

function weights() { return weigh(rd, sel, x); }
function renderHUD() {
  if (!rd) return;
  const task = rd.mode === 'sum' ? t('sumTask') : rd.unknown === 'crate' ? t('divTask') : t('eqTask');
  hud.task.innerHTML = `<small>${t('task')} · ${t(state.topic)} · ${t(state.diff)}</small>${task}`;
  hud.score.textContent = fmt(t('score'), { a: solvedCount });
  if (solved) {
    hud.ctrl.innerHTML = `<div class="msg">${t('balanced')} ${summary()}</div><button class="btn main" id="bNext">${t('next')}</button>`;
    q('#bNext').onclick = () => { sfx('click'); newRound(); };
  } else if (rd.mode === 'sum') {
    hud.ctrl.innerHTML = `<button class="opt" id="bHint">${t('hint')}</button>`;
    q('#bHint').onclick = hint;
  } else {
    hud.ctrl.innerHTML = `<div class="step"><b>${rd.unknown === 'crate' ? t('crateW') : t('xIs')}</b><button id="bMinus">−</button><span class="val">${x}</span><button id="bPlus">+</button></div>`;
    q('#bMinus').onclick = () => setX(x - 1);
    q('#bPlus').onclick = () => setX(x + 1);
  }
}
function summary() {
  if (rd.mode === 'sum') {
    const L = rd.left.map(it => it.type === 'balloon' ? '− ' + it.label.slice(1) : it.sub ? `${it.label} ${t('of')} ${it.sub}` : it.label);
    const left = rd.left[0].type === 'crate' && !rd.left[0].sub ? `${rd.left.length} × ${rd.left[0].label}` : L.join(' ');
    return `${left} = ${sel.map(i => rd.shelf[i].label).join(' + ')}`;
  }
  return rd.unknown === 'crate' ? `${rd.left[0].label} = ${rd.right.length} × ${x}` : `x = ${x}`;
}
function setX(v) {
  if (solved || state.paused) return;
  x = Math.max(0, Math.min(rd.max, v)); sfx('click');
  updateUnknownLabels(); renderHUD();
}
function hint() {
  if (solved) return;
  sfx('click');
  const wrong = sel.find(i => !rd.shelf[i].sol);
  const need = rd.shelf.findIndex((w, i) => w.sol && !sel.includes(i));
  hintIdx = wrong !== undefined && weights().R > weights().L - EPS ? wrong : need >= 0 ? need : wrong ?? -1;
  hintT = 2.5;
}
function toggle(i) {
  if (solved || state.paused) return;
  const k = sel.indexOf(i);
  if (k >= 0) sel.splice(k, 1); else sel.push(i);
  sfx('pop');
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
  if (rd.mode === 'unknown' && (e.key === 'ArrowRight' || e.key === '+' || e.key === '=' || e.key === 'ArrowUp')) setX(x + 1);
  if (rd.mode === 'unknown' && (e.key === 'ArrowLeft' || e.key === '-' || e.key === 'ArrowDown')) setX(x - 1);
  if (solved && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); newRound(); }
});

// конфетти
const CONF = 120;
const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.16), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
conf.frustumCulled = false; scene.add(conf);
const cp = Array.from({ length: CONF }, (_, i) => { conf.setColorAt(i, new THREE.Color(['#ffc531', '#ff4fa0', '#5ad1ff', '#7dff8a', '#fff'][i % 5])); return { p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0, r: Math.random() * 6 }; });
const dmy = new THREE.Object3D();
function burst() { for (const c of cp) { c.p.set(0, 5, -0.4); c.v.set((Math.random() - .5) * 7, 3 + Math.random() * 5, (Math.random() - .5) * 4); c.life = 2.5; } }
function updConf(dt) {
  cp.forEach((c, i) => {
    if (c.life > 0) { c.life -= dt; c.v.y -= 8 * dt; c.p.addScaledVector(c.v, dt); c.r += dt * 6; } else c.p.y = -9;
    dmy.position.copy(c.p); dmy.rotation.set(c.r, c.r * 0.7, 0); dmy.updateMatrix(); conf.setMatrixAt(i, dmy.matrix);
  });
  conf.instanceMatrix.needsUpdate = true;
}

onLang(() => { for (const m of [...leftM, ...rightM, ...shelfM]) setLabel(m); renderHUD(); });

initUI({
  str: STR,
  title: { ru: 'Весы', en: 'Balance Quest' },
  sub: { ru: 'Уравновесь весы — математика спрятана в гирях, ящиках и шарике', en: 'Balance the scale — the maths is hidden in weights, crates and a balloon' },
  how: {
    ru: ['Слева лежит груз: гиря, ящики, «3/4 от 20», «25% от 80» или ящики x', 'Шарик тянет вверх: он вычитает свой вес', 'Клади гири с полки на правую чашу (клик). Весы сами покажут, где тяжелее', 'Для деления и уравнений подбирай вес кнопками − / + (или стрелками)', 'Времени не считаем — думай спокойно. Пауза — ⏸ или P'],
    en: ['The left pan holds a load: a weight, crates, “3/4 of 20”, “25% of 80” or x boxes', 'The balloon pulls up — it subtracts its weight', 'Click weights on the shelf to put them on the right pan. The scale shows which side is heavier', 'For division and equations try values with − / + (or arrow keys)', 'No timer — take your time. Pause — ⏸ or P'],
  },
  ready: () => loaded >= NEED,
  onStart: () => { solvedCount = 0; hud.root.hidden = false; newRound(); },
  onMenu: () => { hud.root.hidden = true; clearRound(); rd = null; },
});

// ---------- цикл ----------
const clock = new THREE.Clock();
const Z = new THREE.Vector3(0, 0, 1);
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const live = state.inGame && !state.paused && rd;
  if (live) {
    const w = weights();
    const diff = w.R - w.L, big = Math.max(Math.abs(w.L), Math.abs(w.R), 1e-6);
    const goal = Math.abs(diff) < EPS ? 0 : Math.sign(diff) * Math.max(0.07, Math.min(0.3, Math.abs(diff) / big * 0.6));
    omega += ((goal - theta) * 30 - omega * 6) * dt;
    theta += omega * dt;
    if (!solved && balanced(w) && Math.abs(theta) < 0.01 && Math.abs(omega) < 0.05 && (rd.mode === 'unknown' || sel.length)) {
      solved = true; solvedCount++; sfx('win'); burst(); renderHUD();
    }
    if (hintT > 0) hintT -= dt;
  }
  beam.rotation.z = -theta;
  // чаши висят на концах коромысла
  [-1, 1].forEach((s, i) => {
    const end = new THREE.Vector3(s * ARM, 0, 0).applyAxisAngle(Z, -theta).add(PIV);
    pans[i].g.position.set(end.x, end.y - HANG, end.z);
    for (const c of pans[i].chains) {
      const a = pans[i].g.position.clone().add(c.userData.off), mid = a.clone().add(end).multiplyScalar(0.5);
      c.position.copy(mid); c.scale.y = a.distanceTo(end);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(a).normalize());
    }
  });
  if (rd) {
    layout(false, dt);
    shelfM.forEach((m, i) => {
      const s = hintT > 0 && i === hintIdx ? 1 + Math.sin(performance.now() / 120) * 0.12 + 0.1 : 1;
      m.scale.setScalar(s);
      const lb = m.userData.label, w = sel.includes(i) ? 0.72 : 1.05;
      lb.scale.set(w, w / 2, 1);
    });
    for (const m of leftM) if (m.userData.ball) m.userData.ball.position.x = Math.sin(performance.now() / 700) * 0.08;
  }
  if (live) updConf(dt);
  renderer.render(scene, camera);
}
tick();
window.__game = { get rd() { return rd; }, get solved() { return solved; }, toggle, setX, get count() { return solvedCount; }, newRound };

// Генератор раундов для весов. Левая и правая чаша: const + xCount·x (+ выбранные гири справа).
export const R = (a, b, rnd = Math.random) => a + Math.floor(rnd() * (b - a + 1));
export const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];
export const shuffle = (a, rnd = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const D = { easy: 0, medium: 1, hard: 2 };
const by = (diff, arr) => arr[D[diff]];
const gcd = (a, b) => b ? gcd(b, a % b) : a;
export const EPS = 1e-9;

// Дробь как {n,d}: подпись и значение
export const fr = (n, d) => { const g = gcd(n, d); return { n: n / g, d: d / g }; };
export const frLabel = f => f.d === 1 ? String(f.n) : `${f.n}/${f.d}`;

// Разбить целое T на k положительных частей
function split(T, k, r) {
  if (k <= 1 || T < k) return [T];
  const cuts = new Set();
  while (cuts.size < k - 1) cuts.add(R(1, T - 1, r));
  const c = [0, ...[...cuts].sort((a, b) => a - b), T];
  return c.slice(1).map((v, i) => v - c[i]);
}
// Полка: части решения + отвлекающие гири
function shelfFor(T, k, nDistract, maxV, r) {
  const parts = split(T, k, r);
  const shelf = parts.map(v => ({ v, label: String(v), sol: true }));
  const used = new Set(parts);
  let guard = 0;
  while (shelf.length < parts.length + nDistract && guard++ < 200) {
    const v = R(1, Math.max(3, maxV), r);
    if (used.has(v)) continue;
    used.add(v); shelf.push({ v, label: String(v), sol: false });
  }
  return shuffle(shelf, r);
}

function sumRound(topic, diff, r, stage = 1) {
  const k = by(diff, [2, 3, R(3, 4, r)]);
  const nd = Math.max(2, by(diff, [3, 4, 5]) + stage - 1); // разгон: меньше лишних гирь в начале раунда
  let T, left;
  switch (topic) {
    case 'add': {
      T = R(...by(diff, [[6, 20], [20, 100], [100, 500]]), r);
      left = [{ type: 'block', v: T, label: String(T) }];
      break;
    }
    case 'sub': {
      const A = R(...by(diff, [[10, 20], [30, 100], [100, 500]]), r);
      const K = R(...by(diff, [[2, 8], [10, 29], [30, 99]]), r);
      T = A - K;
      left = [{ type: 'block', v: A, label: String(A) }, { type: 'balloon', v: -K, label: '−' + K }];
      break;
    }
    case 'mul': {
      const n = R(...by(diff, [[2, 3], [2, 5], [3, 9]]), r), a = R(...by(diff, [[2, 5], [3, 9], [6, 12]]), r);
      T = n * a;
      left = Array.from({ length: n }, () => ({ type: 'crate', v: a, label: String(a) }));
      break;
    }
    case 'frac': {
      if (diff === 'hard') return fracWeightsRound(r);
      const [n, d] = pick(by(diff, [[[1, 2], [1, 3], [1, 4]], [[2, 3], [3, 4], [1, 5], [2, 5], [3, 5]], [[3, 8], [5, 6], [4, 5]]]), r);
      const whole = d * R(...by(diff, [[2, 6], [2, 12], [3, 15]]), r);
      T = whole * n / d;
      left = [{ type: 'crate', v: T, label: `${n}/${d}`, sub: String(whole), expr: { kind: 'of', n, d, whole } }];
      break;
    }
    case 'pct': {
      const p = pick(by(diff, [[50, 10, 100], [25, 20, 75, 50, 10], [15, 5, 40, 35, 120, 60]]), r);
      let whole;
      do whole = R(...by(diff, [[1, 10], [1, 20], [2, 40]]), r) * by(diff, [10, 20, 20]); while ((whole * p) % 100);
      T = whole * p / 100;
      left = [{ type: 'crate', v: T, label: `${p}%`, sub: String(whole), expr: { kind: 'pct', p, whole } }];
      break;
    }
  }
  const shelf = shelfFor(T, Math.min(k, T), nd, Math.max(T, 10), r);
  return { topic, diff, mode: 'sum', left, right: [], shelf, target: T };
}

// Сложно/дроби: дробные гири, сумма = дробь слева
function fracWeightsRound(r) {
  const den = pick([4, 6, 8, 12], r);
  const opts = { 4: [[1, 2], [1, 4], [3, 4]], 6: [[1, 2], [1, 3], [1, 6], [2, 3], [5, 6]], 8: [[1, 2], [1, 4], [1, 8], [3, 8], [3, 4]], 12: [[1, 2], [1, 3], [1, 4], [1, 6], [1, 12], [5, 12], [2, 3]] }[den];
  let a, b;
  do { a = pick(opts, r); b = pick(opts, r); } while (a[0] * den / a[1] + b[0] * den / b[1] > den || (a[0] === b[0] && a[1] === b[1] && r() < 0.7));
  const num = a[0] * den / a[1] + b[0] * den / b[1];
  const T = fr(num, den);
  const shelf = [a, b].map(([n, d]) => ({ v: n / d, label: frLabel(fr(n, d)), sol: true }));
  const used = new Set(shelf.map(s => s.label));
  for (const [n, d] of shuffle([...opts], r)) { if (shelf.length >= 6) break; const l = frLabel(fr(n, d)); if (!used.has(l)) { used.add(l); shelf.push({ v: n / d, label: l, sol: false }); } }
  return { topic: 'frac', diff: 'hard', mode: 'sum', left: [{ type: 'block', v: T.n / T.d, label: frLabel(T) }], right: [], shelf: shuffle(shelf, r), target: T.n / T.d };
}

function divRound(diff, r, stage = 1) {
  const kr = by(diff, [[2, 3], [2, 6], [3, 9]]), qr = by(diff, [[2, 5], [3, 9], [6, 15]]);
  const half = ([a, b]) => stage === 0 ? [a, Math.max(a, Math.ceil((a + b) / 2))] : [a, b];
  const k = R(...half(kr), r), q = R(...half(qr), r);
  const T = k * q;
  return { topic: 'div', diff, mode: 'unknown', unknown: 'crate', left: [{ type: 'block', v: T, label: String(T) }], right: Array.from({ length: k }, () => ({ type: 'ucrate', label: '?' })), L: { c: T, x: 0 }, Rt: { c: 0, x: k }, answer: q, max: by(diff, [10, 20, 30]) };
}
function eqRound(diff, r, stage = 1) {
  const xr = by(diff, [[1, 9], [2, 12], [2, 15]]);
  const x = R(xr[0], stage === 0 ? Math.ceil((xr[0] + xr[1]) / 2) : xr[1], r);
  let a, b, d = 0, c;
  if (diff === 'easy') { a = 1; b = R(1, 9, r); }
  else if (diff === 'medium') { a = R(2, 4, r); b = r() < 0.5 ? 0 : R(1, 12, r); }
  else { a = R(3, 6, r); d = R(1, a - 1, r); b = R(1, 15, r); }
  c = a * x + b - d * x; // a·x + b = d·x + c
  const left = [...Array.from({ length: a }, () => ({ type: 'xbox', label: 'x' })), ...(b ? [{ type: 'block', v: b, label: String(b) }] : [])];
  const right = [...Array.from({ length: d }, () => ({ type: 'xbox', label: 'x' })), { type: 'block', v: c, label: String(c) }];
  return { topic: 'eq', diff, mode: 'unknown', unknown: 'x', left, right, L: { c: b, x: a }, Rt: { c, x: d }, answer: x, max: by(diff, [12, 20, 25]) };
}

// stage: 0 — разминка, 1 — обычно, 2 — финал раунда (больше отвлекающих гирь)
export function makeRound(topic, diff, r = Math.random, stage = 1) {
  if (topic === 'mix') topic = pick(['add', 'sub', 'mul', 'div', 'eq'], r);
  if (topic === 'div') return divRound(diff, r, stage);
  if (topic === 'eq') return eqRound(diff, r, stage);
  return sumRound(topic, diff, r, stage);
}

// Вес чаш: sel — индексы выбранных гирь с полки, x — выбранное значение неизвестного
export function weigh(rd, sel = [], x = 0) {
  if (rd.mode === 'sum') {
    const right = sel.reduce((s, i) => s + rd.shelf[i].v, 0);
    return { L: rd.target, R: right };
  }
  return { L: rd.L.c + rd.L.x * x, R: rd.Rt.c + rd.Rt.x * x };
}
export const balanced = w => Math.abs(w.L - w.R) < EPS;

// node test/gen.test.mjs — независимая проверка: считаем вес по подписям
import { makeRound } from '../gen.js';
const P = s => { s = s.replace('−', '-'); if (s.includes('/')) { const [a, b] = s.split('/'); return +a / +b; } return +s; };
function itemW(it, x) {
  if (it.type === 'xbox' || it.type === 'ucrate') return x;
  if (it.sub !== undefined) return it.label.endsWith('%') ? parseFloat(it.label) * +it.sub / 100 : P(it.label) * +it.sub;
  return P(it.label);
}
const side = (items, x) => items.reduce((s, it) => s + itemW(it, x), 0);
let fails = 0, n = 0;
for (const t of ['add','sub','mul','div','mix','frac','pct','eq']) for (const d of ['easy','medium','hard']) {
  let ex;
  for (let i = 0; i < 500; i++) {
    const rd = makeRound(t, d, Math.random, i % 3); n++; ex = rd;
    if (rd.mode === 'sum') {
      const L = side(rd.left, 0);
      const sol = rd.shelf.filter(s => s.sol).reduce((s, w) => s + P(w.label), 0);
      if (Math.abs(L - sol) > 1e-9 || L <= 0) { fails++; console.log('sum mismatch', t, d, L, sol, JSON.stringify(rd)); }
      if (!Number.isInteger(L) && !(t === 'frac' && d === 'hard')) { fails++; console.log('non-int', t, d, L); }
      const distr = rd.shelf.filter(s => !s.sol).map(s => s.label);
      if (distr.some(l => rd.shelf.filter(s => s.label === l).length > 1)) { fails++; console.log('dup distractor', t, d); }
    } else {
      const bal = x => Math.abs(side(rd.left, x) - side(rd.right, x)) < 1e-9;
      const roots = []; for (let x = 0; x <= 100; x++) if (bal(x)) roots.push(x);
      if (roots.length !== 1 || roots[0] !== rd.answer || rd.answer > rd.max || rd.answer < 1) { fails++; console.log('unknown', t, d, roots, rd.answer, JSON.stringify(rd)); }
    }
  }
  const show = it => it.type + ':' + it.label + (it.sub ? ' от ' + it.sub : '');
  console.log(t.padEnd(5), d.padEnd(6), ex.mode, 'L[', ex.left.map(show).join(' '), '] R[', (ex.right || []).map(show).join(' '), ']', ex.shelf ? 'shelf ' + ex.shelf.map(s => s.label).join(',') : 'x=' + ex.answer);
}
console.log(fails ? 'FAIL ' + fails : 'OK ' + n + ' rounds'); process.exit(fails ? 1 : 0);

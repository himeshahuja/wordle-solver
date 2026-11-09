// node tests/check.mjs
//
// Checks the colour rules, the narrowing, the entropy sums and the opening
// table, then plays every possible answer and checks each game.

import { ANSWERS, OTHERS } from '../js/words.js';
import { OPENING } from '../js/opening.js';
import { Lexicon, PATTERNS, SOLVED, feedback, fits, fromTiles, narrow, split, toTiles } from '../js/solver.js';
import { playAll } from '../js/bench.js';
import { opening } from '../scripts/opening.mjs';

let failed = 0, passed = 0;
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log(`FAIL ${what}`); } };
const tiles = (g, a) => toTiles(feedback(g, a)).map((c) => '.yg'[c]).join('');

const lex = new Lexicon(ANSWERS, OTHERS);
console.log(`${lex.answerCount} answers, ${lex.words.length} allowed guesses`);

// 1. The colour rules, worked out by hand. Greens first; then each yellow
// uses up one unmatched copy of its letter, left to right.
for (const [g, a, want] of [
  ['crane', 'crane', 'ggggg'],
  ['speed', 'abide', '..y.y'], // two Es guessed, one in the answer: only the first is yellow
  ['eerie', 'there', 'y.y.g'], // the green E takes one copy, the first E gets the other
  ['llama', 'hello', 'yy...'], // two Ls in both: both yellow
  ['robot', 'floor', 'yy.g.'],
  ['geese', 'eagle', 'yy..g'],
  ['abbey', 'babes', 'yygg.'],
  ['sissy', 'sassy', 'g.ggg'],
  ['dodge', 'odder', 'yyg.y'],
]) check(tiles(g, a) === want, `${g} vs ${a}: got ${tiles(g, a)}, want ${want}`);

// 2. Patterns round-trip, and only the answer itself scores five greens.
for (let p = 0; p < PATTERNS; p++) check(fromTiles(toTiles(p)) === p, `pattern ${p} round-trips`);
const rand = ((s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32))(9);
let pairs = 0;
for (let i = 0; i < 20000; i++) {
  const g = lex.words[(rand() * lex.words.length) | 0], a = ANSWERS[(rand() * ANSWERS.length) | 0];
  const p = feedback(g, a);
  if ((p === SOLVED) !== (g === a)) check(false, `${g} vs ${a} solved only if equal`);
  // Narrowing by the colours a guess really got always keeps the answer.
  if (i < 3000 && !narrow(lex, lex.answers, g, p).some((c) => lex.words[c] === a)) check(false, `narrowing by ${g} keeps ${a}`);
  pairs++;
}
check(true, `${pairs} random pairs`);

// 3. The entropy sum against a direct count.
for (const g of ['soare', 'fuzzy', 'crane', 'qajaq']) {
  const [G, gi] = lex.guessCodes(g);
  const bits = split(lex, G, gi, lex.answers);
  const groups = new Map();
  for (const a of ANSWERS) { const p = feedback(g, a); groups.set(p, (groups.get(p) || 0) + 1); }
  let direct = 0;
  for (const n of groups.values()) direct -= (n / ANSWERS.length) * Math.log2(n / ANSWERS.length);
  check(Math.abs(bits - direct) < 1e-9, `${g}: ${bits} bits vs ${direct} counted directly`);
}

// 4. Falling back to every allowed word when no listed answer fits.
{
  const word = OTHERS[0]; // allowed as a guess, never an answer
  const history = [{ word: 'soare', pattern: feedback('soare', word) }, { word: 'clint', pattern: feedback('clint', word) }];
  let h = history;
  let r = fits(lex, h);
  // Keep guessing words that fit until the listed answers run out.
  while (!r.fallback && r.cands.length) {
    const g = lex.words[r.cands[0]];
    h = [...h, { word: g, pattern: feedback(g, word) }];
    r = fits(lex, h);
  }
  check(r.fallback && r.cands.some((c) => lex.words[c] === word), `${word} is found once no listed answer fits`);
  const none = fits(lex, [{ word: 'soare', pattern: SOLVED }, { word: 'crane', pattern: SOLVED }]);
  check(none.cands.length === 0, 'colours no word can have leave nothing');
}

// 5. The precomputed opening matches a fresh ranking.
{
  const t0 = performance.now();
  const fresh = opening();
  check(JSON.stringify(fresh) === JSON.stringify(OPENING), 'js/opening.js is up to date (run node scripts/opening.mjs)');
  console.log(`opening: ${fresh.slice(0, 3).map((r) => `${r.word} ${r.bits.toFixed(3)}`).join(', ')} (${(performance.now() - t0).toFixed(0)} ms)`);
}

// 6. Every answer, played out. Each game must end on its answer, every guess
// must leave the answer possible, and none may take more than six.
{
  const t0 = performance.now();
  const res = playAll(lex, { first: OPENING[0].word });
  const ms = performance.now() - t0;
  let bad = 0;
  ANSWERS.forEach((a, i) => {
    const path = res.paths[i];
    if (path.at(-1) !== a || path.length !== res.guesses[i]) bad++;
    let cands = lex.answers;
    for (const g of path) {
      cands = narrow(lex, cands, g, feedback(g, a));
      if (!cands.some((c) => lex.words[c] === a)) { bad++; break; }
    }
  });
  check(bad === 0, `${bad} games broke the rules`);
  check(res.hist[6] === 0, `${res.hist[6]} answers took more than six guesses`);
  check(Math.max(...res.guesses) <= 6, 'every answer within six');
  console.log(`all ${lex.answerCount} answers: ${res.mean.toFixed(4)} guesses on average, ${res.hist.slice(0, 6).map((n, i) => `${i + 1}: ${n}`).join(', ')}; lost ${res.hist[6]} (${(ms / 1000).toFixed(1)} s, ${res.nodes} positions)`);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

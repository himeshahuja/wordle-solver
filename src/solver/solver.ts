// The solver: Wordle's feedback rules, and picking the guess that is expected
// to tell us the most. No DOM here, so the tests and the worker share it.

export const LEN = 5;
export const PATTERNS = 243; // 3^5 colourings of five tiles
export const GRAY = 0, YELLOW = 1, GREEN = 2;
export const SOLVED = 242; // five greens: 2 * (1 + 3 + 9 + 27 + 81)

/** 0 gray, 1 yellow, 2 green. */
export type Colour = 0 | 1 | 2;
/** Word indices into a Lexicon. */
export type Cands = Int32Array | number[];

/** A guess as the panel shows it. */
export interface Ranked { word: string; bits: number; candidate: boolean; cost: number }
/** A ranked guess, with its index in the lexicon. */
export interface Row extends Ranked { index: number }
/** A guess played, and the colours it got (0 to 242). */
export interface Played { word: string; pattern: number }

const POW = [1, 3, 9, 27, 81];
const A = 97; // 'a'

// Every word becomes five letter numbers (0 to 25) in one flat array.
export function encode(words: string[]) {
  const out = new Uint8Array(words.length * LEN);
  words.forEach((w, i) => { for (let k = 0; k < LEN; k++) out[i * LEN + k] = w.charCodeAt(k) - A; });
  return out;
}

const spare = new Uint8Array(26);

// The colours guess `g` (in codes G) gets against answer `a` (in codes W), as
// one number from 0 to 242 (tile k is digit k in base 3). Greens are settled
// first. Then each yellow uses up one of the answer's letters that is still
// unmatched, left to right, so a letter guessed twice is only yellow twice if
// the answer has it twice.
export function score(G: Uint8Array, g: number, W: Uint8Array, a: number) {
  g *= LEN; a *= LEN;
  let greens = 0, p = 0;
  for (let k = 0; k < LEN; k++) {
    const x = W[a + k];
    if (G[g + k] === x) greens |= 1 << k;
    else spare[x]++;
  }
  for (let k = 0; k < LEN; k++) {
    if (greens & (1 << k)) p += 2 * POW[k];
    else {
      const y = G[g + k];
      if (spare[y]) { spare[y]--; p += POW[k]; }
    }
  }
  for (let k = 0; k < LEN; k++) spare[W[a + k]] = 0;
  return p;
}

// The same rules on plain strings, for the page and the tests.
export function feedback(guess: string, answer: string) {
  return score(encode([guess]), 0, encode([answer]), 0);
}

export const toTiles = (p: number) => POW.map((d) => Math.floor(p / d) % 3) as Colour[];
export const fromTiles = (tiles: number[]) => tiles.reduce((p, c, k) => p + c * POW[k], 0);

// log2 of every whole number up to n, shared by every entropy sum.
let LOG = new Float64Array(1);
function logs(n: number) {
  if (LOG.length > n) return LOG;
  LOG = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) LOG[i] = Math.log2(i);
  return LOG;
}

// All the words the solver knows: every allowed guess, with the possible
// answers marked.
export class Lexicon {
  words: string[];
  codes: Uint8Array;
  answerCount: number;
  index: Map<string, number>;
  answers: Int32Array;
  all: Int32Array;

  constructor(answers: string[], others: string[]) {
    this.words = [...answers, ...others];
    this.codes = encode(this.words);
    this.answerCount = answers.length;
    this.index = new Map(this.words.map((w, i) => [w, i]));
    this.answers = Int32Array.from(answers, (_, i) => i);
    this.all = Int32Array.from(this.words, (_, i) => i);
  }

  isAnswer(i: number) { return i < this.answerCount; }

  // A guess that may not be in the lists: its own codes and index 0.
  guessCodes(word: string): [Uint8Array, number] {
    const i = this.index.get(word);
    return i == null ? [encode([word]), 0] : [this.codes, i];
  }
}

// How the remaining answers split by the colours `g` would get. `counts` has
// one slot per pattern; the return value is the expected information in bits.
export function split(lex: Lexicon, G: Uint8Array, g: number, cands: Cands, counts = new Int32Array(PATTERNS)) {
  counts.fill(0);
  const W = lex.codes;
  for (let i = 0; i < cands.length; i++) counts[score(G, g, W, cands[i])]++;
  const n = cands.length, L = logs(n);
  let sum = 0;
  for (let p = 0; p < PATTERNS; p++) if (counts[p] > 1) sum += counts[p] * L[counts[p]];
  return n ? L[n] - sum / n : 0;
}

// The answers still consistent with `guess` having got pattern `p`.
export function narrow(lex: Lexicon, cands: Cands, guess: string, p: number): Int32Array {
  const [G, g] = lex.guessCodes(guess);
  const W = lex.codes;
  return (cands instanceof Int32Array ? cands : Int32Array.from(cands)).filter((c) => score(G, g, W, c) === p);
}

// The answers that fit every guess so far. If no listed answer fits (the
// puzzle used a word outside the list), every allowed word that fits is
// considered instead, and `fallback` says so.
export function fits(lex: Lexicon, history: Played[]): { cands: Int32Array; fallback: boolean } {
  let cands = lex.answers;
  for (const h of history) cands = narrow(lex, cands, h.word, h.pattern);
  if (cands.length || !history.length) return { cands, fallback: false };
  cands = lex.all;
  for (const h of history) cands = narrow(lex, cands, h.word, h.pattern);
  return { cands, fallback: true };
}

// How many guesses it should take to finish once `bits` of uncertainty are
// left (0 bits: one answer left, so one more guess). It only has to rank
// guesses well, not predict game length: the slope was picked by playing
// every answer with a range of curves and keeping the lowest average.
export const finish = (bits: number) => 1 + bits / 2;

export interface RankOptions {
  top?: number;
  pool?: Cands;
  curve?: (bits: number) => number;
  onProgress?: (p: number) => void;
}

// Ranks every allowed guess for the remaining answers. Entropy says how much
// a guess tells us; a guess that could itself be the answer also has a 1/n
// chance of ending the game now. Each guess is scored by the guesses it is
// expected to take from here (this one included), and the lowest wins.
export function rank(lex: Lexicon, cands: Cands, { top = 12, pool = lex.all, curve = finish, onProgress }: RankOptions = {}): Row[] {
  const n = cands.length;
  if (!n) return [];
  const isCand = new Uint8Array(lex.words.length);
  for (const c of cands) isCand[c] = 1;
  const counts = new Int32Array(PATTERNS);
  const L = logs(n);
  const best: Row[] = [];
  const W = lex.codes;
  for (let i = 0; i < pool.length; i++) {
    const g = pool[i];
    const bits = n === 1 ? 0 : split(lex, W, g, cands, counts);
    // Expected log2 of the answers left afterwards. If g could be the answer,
    // that average includes the 1/n chance it is (0 bits left), which a miss excludes.
    const left = Math.max(0, L[n] - bits);
    const cost = isCand[g]
      ? 1 + (1 - 1 / n) * (n > 1 ? curve((left * n) / (n - 1)) : 0)
      : 1 + curve(left);
    if (best.length < top || cost < best[best.length - 1].cost) {
      const row: Row = { word: lex.words[g], index: g, bits, candidate: !!isCand[g], cost };
      let k = best.length;
      if (k === top) { best.pop(); k--; }
      while (k > 0 && better(row, best[k - 1])) k--;
      best.splice(k, 0, row);
    }
    if (onProgress && (i & 1023) === 0) onProgress(i / pool.length);
  }
  return best;
}

const better = (a: Row, b: Row) =>
  a.cost < b.cost - 1e-12 || (Math.abs(a.cost - b.cost) <= 1e-12 && (a.candidate !== b.candidate ? a.candidate : a.word < b.word));

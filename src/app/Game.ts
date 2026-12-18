import { ANSWERS, OTHERS } from '../solver/words';
import { OPENING } from '../solver/opening';
import {
  GRAY, LEN, Lexicon, SOLVED, feedback, fits, fromTiles, split, toTiles,
  type Colour, type Played, type Ranked,
} from '../solver/solver';
import type { BenchResult, Reply, Request } from '../solver/protocol';

export const lex = new Lexicon(ANSWERS, OTHERS);
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const fmt = (n: number) => n.toLocaleString('en-US');

export type Mode = 'watch' | 'solve';
export interface Entry extends Played { bits: number; before: number; after: number }
/** How `word` splits `base`; `hit` is the colours it got, if it was played. */
export interface Chart { word: string; base: Int32Array; hit: number | null }
export interface Bench { running: boolean; progress: number; result: BenchResult | null }

export function bitsOf(word: string, base: Int32Array) {
  const [G, g] = lex.guessCodes(word);
  return base.length > 1 ? split(lex, G, g, base) : 0;
}

/** Bits actually gained by a guess. */
export const gained = (h: Entry) => (h.after ? Math.log2(h.before / h.after) : 0);

const randomAnswer = () => ANSWERS[(Math.random() * ANSWERS.length) | 0];

// The worker ranks guesses and runs the full test; replies come back by id.
type Pending = { resolve: (r: Reply) => void; progress?: (p: number) => void };
type Ask = Request extends infer R ? (R extends Request ? Omit<R, 'id'> : never) : never;

class WorkerClient {
  private worker = new Worker(new URL('../solver/worker.ts', import.meta.url), { type: 'module' });
  private nextId = 0;
  private waiting = new Map<number, Pending>();

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const w = this.waiting.get(data.id);
      if (!w) return;
      if (data.type === 'progress') { w.progress?.(data.p); return; }
      this.waiting.delete(data.id);
      w.resolve(data);
    };
  }

  ask<T extends Reply['type']>(msg: Ask, progress?: (p: number) => void): Promise<Extract<Reply, { type: T }>> {
    return new Promise((resolve) => {
      const id = ++this.nextId;
      this.waiting.set(id, { resolve: resolve as (r: Reply) => void, progress });
      this.worker.postMessage({ ...msg, id });
    });
  }

  terminate() { this.worker.terminate(); }
}

/**
 * Everything the page shows, and the moves that change it. The React side
 * re-renders whenever `onChange` fires.
 */
export class Game {
  mode: Mode = 'watch';
  answerInput = '';     // watch mode: the answer box
  guessInput = '';      // solve mode: the guess being typed
  history: Entry[] = [];
  cands: Int32Array = lex.answers; // answers still possible
  fallback = false;     // true once no listed answer fits and every allowed word is in play
  ranks: Ranked[] | null = OPENING.slice(0, 8); // null while the worker is scoring
  chart: Chart | null = null;
  tiles: Colour[] = [GRAY, GRAY, GRAY, GRAY, GRAY]; // solve mode: the colours being entered
  flip = -1;            // the history row whose tiles flip in
  status = '';
  bench: Bench = { running: false, progress: 0, result: null };

  private run = 0;      // bumped to stop a watch-mode game in progress
  private auto = true;  // the demo loops until someone touches it
  private rankToken = 0;
  private worker = new WorkerClient();
  private alive = true;

  constructor(private onChange: () => void) {
    this.reset();
  }

  start() { this.watch(randomAnswer()); }

  dispose() {
    this.alive = false;
    this.run++;
    this.rankToken++;
    this.worker.terminate();
  }

  private changed() { if (this.alive) this.onChange(); }

  get solved() { return this.history.at(-1)?.pattern === SOLVED; }

  private setStatus(text: string) { this.status = text; }

  private reset() {
    this.rankToken++; // a ranking still on its way belongs to the old game
    this.history = [];
    this.cands = lex.answers;
    this.fallback = false;
    this.tiles = [GRAY, GRAY, GRAY, GRAY, GRAY];
    this.flip = -1;
    this.chart = { word: OPENING[0].word, base: lex.answers, hit: null };
  }

  private async updateRanks() {
    const token = ++this.rankToken;
    if (!this.history.length) {
      this.ranks = OPENING.slice(0, 8);
    } else if (!this.cands.length || this.solved) {
      this.ranks = [];
    } else {
      this.ranks = null;
      this.changed();
      const { rows } = await this.worker.ask<'rank'>({ type: 'rank', cands: this.cands, top: 8 });
      if (token !== this.rankToken) return false;
      this.ranks = rows;
    }
    this.changed();
    return true;
  }

  private play(word: string, pattern: number) {
    const before = this.cands;
    const bits = bitsOf(word, before);
    this.history = [...this.history, { word, pattern, bits, before: before.length, after: 0 }];
    Object.assign(this, fits(lex, this.history));
    this.history.at(-1)!.after = this.cands.length;
    this.chart = { word, base: before, hit: pattern };
    this.flip = reduced ? -1 : this.history.length - 1;
  }

  // --- Watch mode -------------------------------------------------------------

  private touched() { this.auto = false; }

  private async watch(answer: string) {
    const run = ++this.run;
    this.answerInput = answer;
    this.reset();
    this.ranks = OPENING.slice(0, 8);
    this.setStatus(`Solving ${answer.toUpperCase()}…`);
    this.changed();
    const pace = this.auto ? 1 : 0.75;
    while (run === this.run) {
      const top = this.ranks?.[0];
      if (!top) { this.setStatus('No word fits.'); this.changed(); return; }
      this.chart = { word: top.word, base: this.cands, hit: null };
      this.changed();
      await wait(900 * pace);
      if (run !== this.run) return;
      this.play(top.word, feedback(top.word, answer));
      this.changed();
      await wait(reduced ? 200 : 1050);
      if (run !== this.run) return;
      // The colours are in: start ranking from there while the chart still
      // shows how they split the answers.
      const ranked = this.updateRanks();
      if (this.solved) {
        const k = this.history.length;
        this.setStatus(`Solved ${answer.toUpperCase()} in ${k} ${k === 1 ? 'guess' : 'guesses'}.`);
        this.changed();
        if (!this.auto) return;
        await wait(2800);
        if (run === this.run && this.auto && this.mode === 'watch') this.watch(randomAnswer());
        return;
      }
      await wait(1200 * pace);
      if (!(await ranked) || run !== this.run) return;
    }
  }

  random() {
    this.touched();
    this.watch(randomAnswer());
  }

  submitAnswer() {
    this.touched();
    const w = this.answerInput.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(w)) this.setStatus('The answer needs five letters.');
    else if (!lex.index.has(w)) this.setStatus(`${w.toUpperCase()} isn’t in the list of allowed words.`);
    else { this.watch(w); return; }
    this.changed();
  }

  typeAnswer(value: string) {
    this.touched();
    this.run++;
    this.answerInput = value.toLowerCase().replace(/[^a-z]/g, '').slice(0, LEN);
    this.changed();
  }

  // --- Solve mode -------------------------------------------------------------

  setGuess(word: string) {
    const prev = this.guessInput;
    this.guessInput = word;
    // Keep colours only where the letter didn't change.
    this.tiles = this.tiles.map((c, k) => (prev[k] !== word[k] ? GRAY : c));
    this.previewTyped();
    this.changed();
  }

  typeGuess(value: string) {
    this.setGuess(value.toLowerCase().replace(/[^a-z]/g, '').slice(0, LEN));
  }

  /** Tapping a tile in the row being entered cycles its colour. */
  cycleTile(k: number) {
    this.tiles = this.tiles.map((c, i) => (i === k ? (((c + 1) % 3) as Colour) : c));
    this.changed();
  }

  private previewTyped() {
    const typed = this.guessInput;
    const word = typed.length === LEN ? typed : this.ranks?.[0]?.word;
    if (word && this.cands.length) this.chart = { word, base: this.cands, hit: null };
  }

  private async refreshSolve() {
    this.changed();
    await this.updateRanks();
    this.previewTyped();
    this.changed();
  }

  async enter() {
    if (this.solved) return;
    if (!this.guessInput && this.ranks?.[0]) { this.setGuess(this.ranks[0].word); return; }
    const word = this.guessInput;
    if (word.length !== LEN) { this.setStatus('A guess needs five letters.'); this.changed(); return; }
    const pattern = fromTiles(this.tiles);
    const wasFallback = this.fallback;
    this.play(word, pattern);
    this.guessInput = '';
    this.tiles = [GRAY, GRAY, GRAY, GRAY, GRAY];
    if (pattern === SOLVED) {
      const k = this.history.length;
      this.setStatus(`Solved in ${k} ${k === 1 ? 'guess' : 'guesses'}.`);
    } else if (!this.cands.length) {
      this.setStatus('No word fits these colours. Check the tiles, or undo the last guess.');
    } else if (this.fallback && !wasFallback) {
      this.setStatus('No answer in the list fits, so every allowed word is in play now.');
    } else this.setStatus('');
    await this.refreshSolve();
  }

  undo() {
    const last = this.history.at(-1);
    if (!last) return;
    this.history = this.history.slice(0, -1);
    Object.assign(this, fits(lex, this.history));
    this.flip = -1;
    this.setStatus('');
    this.guessInput = last.word;
    this.tiles = toTiles(last.pattern);
    this.chart = { word: last.word, base: this.cands, hit: null };
    this.refreshSolve();
  }

  startOver() {
    this.reset();
    this.guessInput = '';
    this.setStatus('');
    this.refreshSolve();
  }

  // --- Modes ------------------------------------------------------------------

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.touched();
    this.mode = mode;
    this.run++;
    this.reset();
    this.setStatus('');
    if (mode === 'solve') {
      this.guessInput = '';
      this.refreshSolve();
    } else {
      this.ranks = OPENING.slice(0, 8);
      this.changed();
    }
  }

  // --- Every answer -----------------------------------------------------------

  async runBench() {
    this.bench = { ...this.bench, running: true, progress: 0 };
    this.changed();
    const res = await this.worker.ask<'bench'>({ type: 'bench', first: OPENING[0].word }, (p) => {
      this.bench = { ...this.bench, progress: p };
      this.changed();
    });
    this.bench = { running: false, progress: 1, result: res };
    this.changed();
  }
}

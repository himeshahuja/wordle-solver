import { describe, expect, it } from 'vitest';
import { ANSWERS, OTHERS } from '../src/solver/words';
import { OPENING } from '../src/solver/opening';
import { Lexicon, PATTERNS, SOLVED, feedback, fits, fromTiles, narrow, rank, split, toTiles } from '../src/solver/solver';
import { playAll } from '../src/solver/bench';

const lex = new Lexicon(ANSWERS, OTHERS);
const tiles = (g: string, a: string) => toTiles(feedback(g, a)).map((c) => '.yg'[c]).join('');

describe('colour rules', () => {
  // Greens first; then each yellow uses up one unmatched copy of its letter, left to right.
  it.each([
    ['crane', 'crane', 'ggggg'],
    ['speed', 'abide', '..y.y'], // two Es guessed, one in the answer: only the first is yellow
    ['eerie', 'there', 'y.y.g'], // the green E takes one copy, the first E gets the other
    ['llama', 'hello', 'yy...'], // two Ls in both: both yellow
    ['robot', 'floor', 'yy.g.'],
    ['geese', 'eagle', 'yy..g'],
    ['abbey', 'babes', 'yygg.'],
    ['sissy', 'sassy', 'g.ggg'],
    ['dodge', 'odder', 'yyg.y'],
  ])('%s against %s is %s', (g, a, want) => {
    expect(tiles(g, a)).toBe(want);
  });

  it('round-trips every pattern', () => {
    for (let p = 0; p < PATTERNS; p++) expect(fromTiles(toTiles(p))).toBe(p);
  });

  it('only the answer itself scores five greens, and narrowing keeps the answer', () => {
    const rand = ((s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32))(9);
    for (let i = 0; i < 20000; i++) {
      const g = lex.words[(rand() * lex.words.length) | 0];
      const a = ANSWERS[(rand() * ANSWERS.length) | 0];
      const p = feedback(g, a);
      expect(p === SOLVED).toBe(g === a);
      if (i < 3000) expect(narrow(lex, lex.answers, g, p).some((c) => lex.words[c] === a)).toBe(true);
    }
  });
});

describe('entropy', () => {
  it.each(['soare', 'fuzzy', 'crane', 'qajaq'])('%s matches a direct count', (g) => {
    const [G, gi] = lex.guessCodes(g);
    const bits = split(lex, G, gi, lex.answers);
    const groups = new Map<number, number>();
    for (const a of ANSWERS) { const p = feedback(g, a); groups.set(p, (groups.get(p) || 0) + 1); }
    let direct = 0;
    for (const n of groups.values()) direct -= (n / ANSWERS.length) * Math.log2(n / ANSWERS.length);
    expect(Math.abs(bits - direct)).toBeLessThan(1e-9);
  });
});

describe('positions', () => {
  it('falls back to every allowed word when no listed answer fits', () => {
    const word = OTHERS[0]; // allowed as a guess, never an answer
    let h = [{ word: 'soare', pattern: feedback('soare', word) }, { word: 'clint', pattern: feedback('clint', word) }];
    let r = fits(lex, h);
    // Keep guessing words that fit until the listed answers run out.
    while (!r.fallback && r.cands.length) {
      const g = lex.words[r.cands[0]];
      h = [...h, { word: g, pattern: feedback(g, word) }];
      r = fits(lex, h);
    }
    expect(r.fallback).toBe(true);
    expect(r.cands.some((c) => lex.words[c] === word)).toBe(true);
  });

  it('colours no word can have leave nothing', () => {
    expect(fits(lex, [{ word: 'soare', pattern: SOLVED }, { word: 'crane', pattern: SOLVED }]).cands.length).toBe(0);
  });
});

describe('the solver', () => {
  it('has an up-to-date opening table', () => {
    const fresh = rank(lex, lex.answers, { top: 12 }).map(({ word, bits, candidate, cost }) => ({
      word, bits: +bits.toFixed(6), candidate, cost: +cost.toFixed(6),
    }));
    // If the solver changed, paste this into src/solver/opening.ts.
    if (JSON.stringify(fresh) !== JSON.stringify(OPENING)) console.log(fresh.map((r) => `  ${JSON.stringify(r)},`).join('\n'));
    expect(fresh).toEqual(OPENING);
  });

  it('solves every answer within six guesses, by the rules', () => {
    const res = playAll(lex, { first: OPENING[0].word });
    ANSWERS.forEach((a, i) => {
      const path = res.paths[i];
      expect(path.at(-1)).toBe(a);
      expect(path.length).toBe(res.guesses[i]);
      // Every guess leaves the answer possible.
      let cands: Int32Array = lex.answers;
      for (const g of path) {
        cands = narrow(lex, cands, g, feedback(g, a));
        expect(cands.some((c) => lex.words[c] === a)).toBe(true);
      }
    });
    expect(res.hist[6]).toBe(0);
    expect(Math.max(...res.guesses)).toBeLessThanOrEqual(6);
  }, 120_000);
});

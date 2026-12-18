// Plays the solver against every possible answer at once. Games that have
// seen the same colours so far are in the same position, so they share one
// decision: the whole run is a tree of guesses, one node per position.

import { type Lexicon, SOLVED, rank, score } from './solver';

export interface PlayAllOptions {
  first?: string;
  curve?: (bits: number) => number;
  onProgress?: (p: number) => void;
}

export function playAll(lex: Lexicon, { first, curve, onProgress }: PlayAllOptions = {}) {
  const W = lex.codes;
  const guesses = new Int32Array(lex.answerCount); // guesses each answer took
  const paths: string[][] = new Array(lex.answerCount); // the words guessed, in order
  let nodes = 0, done = 0;

  const pick = (cands: Int32Array, depth: number) => {
    if (depth === 0 && first != null) return lex.index.get(first)!;
    // One or two left: guess one of them (the scoring would too).
    if (cands.length <= 2) return cands[0];
    return rank(lex, cands, { top: 1, curve })[0].index;
  };

  const visit = (cands: Int32Array, depth: number, path: string[]) => {
    nodes++;
    const g = pick(cands, depth);
    const here = [...path, lex.words[g]];
    const buckets = new Map<number, number[]>();
    for (const c of cands) {
      const p = score(W, g, W, c);
      if (!buckets.has(p)) buckets.set(p, []);
      buckets.get(p)!.push(c);
    }
    for (const [p, group] of buckets) {
      if (p === SOLVED || depth >= 11) {
        for (const c of group) { guesses[c] = p === SOLVED ? depth + 1 : 99; paths[c] = here; }
        done += group.length;
        onProgress?.(done / lex.answerCount);
      } else visit(Int32Array.from(group), depth + 1, here);
    }
  };
  visit(lex.answers, 0, []);

  const hist: number[] = new Array(7).fill(0); // solved in 1..6 guesses, then 7 or more (a loss)
  let total = 0;
  for (const g of guesses) { hist[Math.min(g, 7) - 1]++; total += g; }
  return { guesses, paths, hist, mean: total / lex.answerCount, nodes };
}

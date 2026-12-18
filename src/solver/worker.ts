// The heavy lifting, off the page's thread: ranking every allowed guess, and
// playing every possible answer.

import { ANSWERS, OTHERS } from './words';
import { Lexicon, rank } from './solver';
import { playAll } from './bench';
import type { Request, Reply } from './protocol';

const lex = new Lexicon(ANSWERS, OTHERS);
const post = (msg: Reply) => self.postMessage(msg);

self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { id } = data;
  if (data.type === 'rank') {
    const rows = rank(lex, data.cands, { top: data.top ?? 10 });
    post({ id, type: 'rank', rows });
  } else {
    const t0 = performance.now();
    let last = 0;
    const res = playAll(lex, {
      first: data.first,
      onProgress: (p) => {
        if (p - last >= 0.01 || p === 1) { last = p; post({ id, type: 'progress', p }); }
      },
    });
    // The hardest answers: the ones that took the most guesses.
    const order = [...res.guesses.keys()].sort((a, b) => res.guesses[b] - res.guesses[a] || (lex.words[a] < lex.words[b] ? -1 : 1));
    const hardest = order.slice(0, 6).map((i) => ({ word: lex.words[i], path: res.paths[i] }));
    post({ id, type: 'bench', hist: res.hist, mean: res.mean, hardest, ms: performance.now() - t0 });
  }
};

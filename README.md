<p align="center">
  <img src="public/favicon.svg" alt="" width="72">
</p>

<h1 align="center">Wordle Solver</h1>

<p align="center">An entropy-based Wordle solver: every guess is the word whose colours should tell it the most.</p>

<p align="center">
  <a href="https://himeshahuja.github.io/wordle-solver/"><img src="https://img.shields.io/badge/live_demo-open-CDEB3B?style=flat-square&labelColor=1F3D2B" alt="Live demo"></a>
  <img src="https://img.shields.io/badge/React-1F3D2B?style=flat-square" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-1F3D2B?style=flat-square" alt="TypeScript">
  <img src="https://img.shields.io/badge/Web_Worker-1F3D2B?style=flat-square" alt="Web Worker">
  <img src="https://img.shields.io/badge/tests-19_passing-3A6B4A?style=flat-square" alt="19 tests passing">
</p>

<p align="center">
  <img src="docs/demo.gif" alt="The solver plays VIVID: SOARE leaves 182 answers, CLINT leaves 10, FUDGY leaves 1, and VIVID wins on the fourth guess while the side panel ranks guesses by bits and charts how each one splits the answers" width="100%">
</p>

## Usage

- **Watch it solve:** type an answer, or hit **Random**, then **Solve it**. Each guess shows the bits it was expected to give and the bits it actually gave. Until you touch anything, it loops through random answers.
- **Solve yours:** type the word you played, tap each tile until it matches your colours, and it ranks the best next guesses. Click one to use it.
- **Test on every answer:** plays all 2,309 possible answers and charts how many guesses each one took.
- Tiles: forest is in the right place, moss with a dot is in the word elsewhere, and plain tan is not in the word. In the split chart, the group the guess actually landed in is the spark bar.

## Implementation

A guess's colours sort the answers still possible into groups, one per pattern of greens, yellows and grays (243 patterns). If a guess splits _n_ answers into groups of sizes _s_, seeing its colours is worth, on average,

> H = Σ (s / n) · log₂(n / s) bits.

Each bit halves the answers left. A guess that leaves everything in one group is worth nothing; one that puts every answer in its own group is worth log₂ _n_.

The solver works this out for all 12,953 allowed words against every answer still possible. Pure entropy misses one thing: a guess that could itself be the answer might win on the spot. So each guess is scored by the guesses it's expected to take:

> 1 + (1 − p) · f(bits left after it)

where _p_ is 1/_n_ for a word that could be the answer (0 otherwise), and f(b) = 1 + b/2 estimates the guesses still needed once _b_ bits of uncertainty remain. The ½ was picked by playing every answer with a range of slopes and keeping the best.

Repeated letters follow Wordle's rules: greens are settled first, then each yellow uses up one unmatched copy of its letter, left to right. SPEED against ABIDE gets one yellow E, not two.

The answer list is the original one. If the puzzle uses a word outside it, the solver widens its search to every allowed word once no listed answer fits your colours.

### Results

Every one of the 2,309 answers, opening with SOARE (5.89 bits):

| Guesses | 1 | 2 | 3 | 4 | 5 | 6 | Lost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Answers | 0 | 52 | 1,214 | 969 | 72 | 2 | 0 |

That's **3.462 guesses on average**, and every answer within six.

| Scoring | Average | Six-guess games | Lost |
| --- | --- | --- | --- |
| Pure entropy (most bits wins) | 3.463 | 1 | 0 |
| Entropy plus the chance of winning now | 3.462 | 2 | 0 |

Accounting for an immediate win trims the average slightly; the bits do almost all of the work.

The best openers by bits: SOARE 5.885, ROATE 5.885, RAISE 5.878, REAST 5.868, RAILE 5.865, SLATE 5.856.

### Checked

`npm test` runs:

- The colour rules on hand-worked cases with repeated letters (SPEED/ABIDE, EERIE/THERE, LLAMA/HELLO and more).
- 20,000 random guess and answer pairs: only the answer itself gets five greens. For 3,000 of them, narrowing by the colours the guess got keeps the answer.
- The entropy sum against a direct count.
- Falling back to every allowed word when no listed answer fits.
- `src/solver/opening.ts` matching a fresh ranking of the first guess.
- Every answer played out: each game follows the colours it got, ends on its answer, and takes at most six guesses.

All 19 tests pass.

## Development

```sh
npm install
npm run dev     # local dev server
npm test        # the checks above
npm run build   # production build in dist/
```

| File | What it does |
| --- | --- |
| `src/solver/solver.ts` | Colour rules, entropy and ranking |
| `src/solver/bench.ts` | Plays every answer at once, as a tree of positions |
| `src/solver/worker.ts` | Runs the ranking and the full test off the page's thread |
| `src/solver/opening.ts` | The first-guess ranking, worked out once (the tests print a new one if it goes stale) |
| `src/solver/words.ts` |

Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages.

The word lists are the original Wordle answers and allowed guesses, from [3Blue1Brown's Wordle analysis](https://github.com/3b1b/videos/tree/master/_2022/wordle/data).

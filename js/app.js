import { ANSWERS, OTHERS } from './words.js';
import { OPENING } from './opening.js';
import { GRAY, LEN, Lexicon, PATTERNS, SOLVED, feedback, fits, fromTiles, split, toTiles } from './solver.js';

const lex = new Lexicon(ANSWERS, OTHERS);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const COLOUR = ['gray', 'yellow', 'green'];

// The worker ranks guesses and runs the full test; replies come back by id.
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let nextId = 0;
const waiting = new Map();
worker.onmessage = ({ data }) => {
  const w = waiting.get(data.id);
  if (!w) return;
  if (data.type === 'progress') return w.progress?.(data.p);
  waiting.delete(data.id);
  w.resolve(data);
};
const ask = (msg, progress) => new Promise((resolve) => {
  const id = ++nextId;
  waiting.set(id, { resolve, progress });
  worker.postMessage({ ...msg, id });
});

const state = {
  mode: 'watch',
  answer: null,       // watch mode: the word the solver is after
  history: [],        // { word, pattern, bits, before, after }
  cands: lex.answers, // answers still possible
  fallback: false,    // true once no listed answer fits and every allowed word is in play
  ranks: [],
  chart: null,        // { word, base, hit }: how `word` splits `base`; `hit` is the colours it got
  tiles: [GRAY, GRAY, GRAY, GRAY, GRAY], // solve mode: the colours being entered
  run: 0,             // bumped to stop a watch-mode game in progress
  auto: true,         // the demo loops until someone touches it
};

const position = (history) => fits(lex, history);

function bitsOf(word, base) {
  const [G, g] = lex.guessCodes(word);
  return base.length > 1 ? split(lex, G, g, base) : 0;
}

let rankToken = 0;
async function updateRanks() {
  const token = ++rankToken;
  if (!state.history.length) {
    state.ranks = OPENING.slice(0, 8);
  } else if (!state.cands.length || state.history.at(-1).pattern === SOLVED) {
    state.ranks = [];
  } else {
    state.ranks = null;
    renderRanks();
    const { rows } = await ask({ type: 'rank', cands: state.cands, top: 8 });
    if (token !== rankToken) return false;
    state.ranks = rows;
  }
  renderRanks();
  return true;
}

function play(word, pattern) {
  const before = state.cands;
  const bits = bitsOf(word, before);
  state.history.push({ word, pattern, bits, before: before.length, after: 0 });
  Object.assign(state, position(state.history));
  state.history.at(-1).after = state.cands.length;
  state.chart = { word, base: before, hit: pattern };
}

/* Board ----------------------------------------------------------------------- */

const board = $('board');

function tileHTML(letter, colour, k, opts = {}) {
  const cls = ['tile'];
  if (colour != null) cls.push(`tile--${COLOUR[colour]}`);
  if (opts.flip) cls.push('tile--flip');
  if (opts.ghost) cls.push('tile--ghost');
  if (letter && !opts.ghost && colour == null) cls.push('tile--typed');
  const label = letter ? `${letter.toUpperCase()}${colour != null ? `, ${COLOUR[colour]}` : ''}` : 'empty';
  const tag = opts.button ? 'button type="button"' : 'span';
  return `<${tag} class="${cls.join(' ')}" style="--k:${k}" data-k="${k}" aria-label="${label}">${letter ? letter.toUpperCase() : ''}</${opts.button ? 'button' : 'span'}>`;
}

const gained = (h) => (h.after ? Math.log2(h.before / h.after) : 0);

function renderBoard(flipLast = false) {
  const rows = [];
  const H = state.history;
  H.forEach((h, i) => {
    const tiles = toTiles(h.pattern);
    const flip = flipLast && i === H.length - 1 && !reduced;
    const meta = h.pattern === SOLVED
      ? `<span>Solved</span>`
      : `<span>${h.bits.toFixed(2)} bits expected, ${gained(h).toFixed(2)} gained</span><span>${fmt(h.before)} → ${fmt(h.after)} left</span>`;
    rows.push(`<li class="row"><span class="tiles">${[...h.word].map((c, k) => tileHTML(c, tiles[k], k, { flip })).join('')}</span><span class="meta">${meta}</span></li>`);
  });

  const solved = H.at(-1)?.pattern === SOLVED;
  if (state.mode === 'solve' && !solved) {
    const typed = $('guess').value;
    const ghost = !typed && state.ranks?.[0]?.word;
    const word = typed || ghost || '';
    const tiles = [];
    for (let k = 0; k < LEN; k++) {
      if (ghost) tiles.push(tileHTML(word[k], null, k, { ghost: true }));
      else tiles.push(tileHTML(word[k] || '', word[k] ? state.tiles[k] : null, k, { button: !!word[k] }));
    }
    let meta = '';
    if (typed.length === LEN && state.cands.length) meta = `<span>${bitsOf(typed, state.cands).toFixed(2)} bits expected</span>`;
    else if (ghost) meta = `<span>Suggested</span>`;
    rows.push(`<li class="row row--active"><span class="tiles">${tiles.join('')}</span><span class="meta">${meta}</span></li>`);
  }
  while (rows.length < 6) rows.push(`<li class="row"><span class="tiles">${'<span class="tile"></span>'.repeat(LEN)}</span><span class="meta"></span></li>`);
  board.innerHTML = rows.join('');
}

// Tapping a tile in the row being entered cycles its colour.
board.addEventListener('click', (e) => {
  const t = e.target.closest('.row--active button.tile');
  if (!t) return;
  const k = +t.dataset.k;
  state.tiles[k] = (state.tiles[k] + 1) % 3;
  renderBoard();
  board.querySelector(`.row--active [data-k="${k}"]`)?.focus();
});

/* Panel ----------------------------------------------------------------------- */

function renderLeft() {
  const n = state.cands.length;
  $('left-n').textContent = fmt(n);
  $('left-label').textContent = state.fallback ? (n === 1 ? 'allowed word fits' : 'allowed words fit') : n === 1 ? 'answer left' : 'answers left';
  $('left-bits').textContent = n > 1 ? `${Math.log2(n).toFixed(2)} bits of uncertainty` : n === 1 ? 'No uncertainty left' : 'No word fits these colours';
}

function renderRanks() {
  const tbody = $('ranks').tBodies[0];
  if (state.ranks === null) { tbody.innerHTML = `<tr><td colspan="3" class="wait">Scoring ${fmt(lex.words.length)} guesses…</td></tr>`; return; }
  if (!state.ranks.length) { tbody.innerHTML = `<tr><td colspan="3" class="wait">${state.cands.length ? 'Nothing left to guess.' : 'No word fits these colours.'}</td></tr>`; return; }
  const n = state.cands.length;
  const pick = state.mode === 'solve';
  tbody.innerHTML = state.ranks.map((r, i) => `
    <tr class="${i === 0 ? 'is-top' : ''}">
      <td>${pick ? `<button type="button" class="pick" data-word="${r.word}">${r.word}</button>` : r.word}</td>
      <td>${r.bits.toFixed(2)}</td>
      <td>${r.candidate ? `<i class="yes" aria-hidden="true"></i>1 in ${fmt(n)}` : '<span class="muted">No</span>'}</td>
    </tr>`).join('');
}

$('ranks').addEventListener('click', (e) => {
  const b = e.target.closest('.pick');
  if (!b) return;
  setGuess(b.dataset.word);
  $('guess').focus();
});

// How a guess splits the answers: one bar per colour pattern, biggest group first.
function renderChart() {
  const canvas = $('split');
  const c = state.chart;
  const style = getComputedStyle(document.documentElement);
  const css = (name) => style.getPropertyValue(name).trim();
  const dpr = devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const x = canvas.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, W, H);
  if (!c || !c.base.length) {
    $('split-title').textContent = 'How a guess splits the answers';
    $('split-note').textContent = '';
    return;
  }
  const [G, g] = lex.guessCodes(c.word);
  const counts = new Int32Array(PATTERNS);
  const bits = split(lex, G, g, c.base, counts);
  const groups = [...counts.keys()].filter((p) => counts[p]).sort((a, b) => counts[b] - counts[a] || a - b);
  const max = counts[groups[0]];
  const bw = W / Math.max(groups.length, 24);
  const gap = bw > 6 ? 2 : bw > 3 ? 1 : 0;
  groups.forEach((p, i) => {
    const h = Math.max(1.5, (counts[p] / max) * (H - 4));
    x.fillStyle = p === c.hit ? css('--accent') : p === SOLVED ? css('--green') : css('--bar');
    x.fillRect(i * bw, H - h, Math.max(1, bw - gap), h);
  });
  const n = c.base.length;
  $('split-title').textContent = `How ${c.word.toUpperCase()} splits ${fmt(n)} ${n === 1 ? 'word' : 'words'}`;
  let note = `${fmt(groups.length)} ${groups.length === 1 ? 'group' : 'groups'}; the biggest has ${fmt(max)}. Worth ${bits.toFixed(2)} bits.`;
  if (c.hit != null) note += ` The colours it got leave ${fmt(counts[c.hit])} (highlighted).`;
  $('split-note').textContent = note;
}

function renderWords() {
  const list = $('words');
  const n = state.cands.length;
  $('words-title').textContent = state.fallback ? 'Not in the answer list. Allowed words that fit' : 'Still possible';
  const SHOW = 40;
  const words = [...state.cands.slice(0, SHOW)].map((i) => lex.words[i]);
  list.innerHTML = words.map((w) => `<li>${w}</li>`).join('') + (n > SHOW ? `<li class="more">+${fmt(n - SHOW)} more</li>` : '');
}

function renderAll(flipLast = false) {
  renderBoard(flipLast);
  renderLeft();
  renderRanks();
  renderChart();
  renderWords();
}

const status = (text) => { $('status').textContent = text; };

/* Watch mode ------------------------------------------------------------------ */

function reset() {
  rankToken++; // a ranking still on its way belongs to the old game
  state.history = [];
  state.cands = lex.answers;
  state.fallback = false;
  state.tiles.fill(GRAY);
  state.chart = { word: OPENING[0].word, base: lex.answers, hit: null };
}

async function watch(answer) {
  const run = ++state.run;
  state.answer = answer;
  $('answer').value = answer;
  reset();
  state.ranks = OPENING.slice(0, 8);
  renderAll();
  status(`Solving ${answer.toUpperCase()}…`);
  const pace = state.auto ? 1 : 0.75;
  while (run === state.run) {
    const top = state.ranks[0];
    if (!top) { status('No word fits.'); return; }
    state.chart = { word: top.word, base: state.cands, hit: null };
    renderChart();
    await wait(900 * pace);
    if (run !== state.run) return;
    play(top.word, feedback(top.word, answer));
    renderBoard(true);
    await wait(reduced ? 200 : 1050);
    if (run !== state.run) return;
    // The colours are in: show what they left, and start ranking from there
    // while the chart still shows how they split the answers.
    renderLeft();
    renderChart();
    renderWords();
    const ranked = updateRanks();
    if (state.history.at(-1).pattern === SOLVED) {
      const k = state.history.length;
      status(`Solved ${answer.toUpperCase()} in ${k} ${k === 1 ? 'guess' : 'guesses'}.`);
      if (!state.auto) return;
      await wait(2800);
      if (run === state.run && state.auto && state.mode === 'watch') watch(randomAnswer());
      return;
    }
    await wait(1200 * pace);
    if (!(await ranked) || run !== state.run) return;
  }
}

const randomAnswer = () => ANSWERS[(Math.random() * ANSWERS.length) | 0];

// Any interaction ends the demo loop.
const touched = () => { state.auto = false; };

$('random').addEventListener('click', () => { touched(); watch(randomAnswer()); });
$('watch-controls').addEventListener('submit', (e) => {
  e.preventDefault();
  touched();
  const w = $('answer').value.trim().toLowerCase();
  if (!/^[a-z]{5}$/.test(w)) return status('The answer needs five letters.');
  if (!lex.index.has(w)) return status(`${w.toUpperCase()} isn’t in the list of allowed words.`);
  watch(w);
});
$('answer').addEventListener('input', (e) => {
  touched();
  state.run++;
  e.target.value = e.target.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, LEN);
});

/* Solve mode ------------------------------------------------------------------ */

function setGuess(word) {
  const input = $('guess');
  const prev = input.value;
  input.value = word;
  // Keep colours only where the letter didn't change.
  for (let k = 0; k < LEN; k++) if (prev[k] !== word[k]) state.tiles[k] = GRAY;
  renderBoard();
  previewTyped();
}

function previewTyped() {
  const typed = $('guess').value;
  const word = typed.length === LEN ? typed : state.ranks?.[0]?.word;
  if (word && state.cands.length) {
    state.chart = { word, base: state.cands, hit: null };
    renderChart();
  }
}

$('guess').addEventListener('input', (e) => {
  setGuess(e.target.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, LEN));
});

async function refreshSolve() {
  renderAll();
  await updateRanks();
  renderBoard();
  previewTyped();
}

$('solve-controls').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.history.at(-1)?.pattern === SOLVED) return;
  const input = $('guess');
  if (!input.value && state.ranks?.[0]) { setGuess(state.ranks[0].word); return; }
  const word = input.value;
  if (word.length !== LEN) return status('A guess needs five letters.');
  const pattern = fromTiles(state.tiles);
  play(word, pattern);
  input.value = '';
  state.tiles.fill(GRAY);
  state.ranks = null;
  if (pattern === SOLVED) {
    const k = state.history.length;
    status(`Solved in ${k} ${k === 1 ? 'guess' : 'guesses'}.`);
  } else if (!state.cands.length) {
    status('No word fits these colours. Check the tiles, or undo the last guess.');
  } else if (state.fallback && state.history.length && position(state.history.slice(0, -1)).fallback === false) {
    status('No answer in the list fits, so every allowed word is in play now.');
  } else status('');
  renderAll(true);
  await updateRanks();
  renderBoard();
  previewTyped();
});

$('undo').addEventListener('click', () => {
  if (!state.history.length) return;
  const last = state.history.pop();
  Object.assign(state, position(state.history));
  status('');
  setGuess(last.word);
  state.tiles.splice(0, LEN, ...toTiles(last.pattern));
  refreshSolve();
});

$('reset').addEventListener('click', () => {
  reset();
  $('guess').value = '';
  status('');
  refreshSolve();
});

/* Modes ----------------------------------------------------------------------- */

function setMode(mode) {
  touched();
  state.mode = mode;
  state.run++;
  $('tab-watch').setAttribute('aria-selected', mode === 'watch');
  $('tab-solve').setAttribute('aria-selected', mode === 'solve');
  $('watch-controls').hidden = mode !== 'watch';
  $('solve-controls').hidden = mode !== 'solve';
  $('hint').hidden = mode !== 'solve';
  reset();
  status('');
  if (mode === 'solve') {
    $('guess').value = '';
    refreshSolve();
    $('guess').focus();
  } else {
    state.ranks = OPENING.slice(0, 8);
    renderAll();
  }
}
$('tab-watch').addEventListener('click', () => state.mode !== 'watch' && setMode('watch'));
$('tab-solve').addEventListener('click', () => state.mode !== 'solve' && setMode('solve'));

/* Every answer ---------------------------------------------------------------- */

$('bench').addEventListener('click', async () => {
  const btn = $('bench');
  btn.disabled = true;
  const bar = $('bench-progress');
  bar.hidden = false;
  bar.firstElementChild.style.width = '0%';
  const res = await ask({ type: 'bench', first: OPENING[0].word }, (p) => { bar.firstElementChild.style.width = `${(p * 100).toFixed(1)}%`; });
  bar.hidden = true;
  btn.disabled = false;
  btn.textContent = 'Run again';
  const max = Math.max(...res.hist);
  $('hist').innerHTML = res.hist.map((n, i) => `
    <li${i === 6 ? ' class="lost"' : ''}><span>${i === 6 ? 'Lost' : i + 1}</span><i style="--w:${n / max}"></i><b>${fmt(n)}</b></li>`).join('');
  const lost = res.hist[6];
  const hard = res.hardest[0];
  $('bench-note').textContent = `${res.mean.toFixed(3)} guesses on average over all ${fmt(lex.answerCount)} answers, ${lost ? `${fmt(lost)} lost` : 'none lost'}. `
    + `Hardest: ${hard.path.map((w) => w.toUpperCase()).join(' → ')}. Took ${(res.ms / 1000).toFixed(1)} s.`;
  $('bench-out').hidden = false;
});

/* Start ----------------------------------------------------------------------- */

addEventListener('resize', () => renderChart());
reset();
state.ranks = OPENING.slice(0, 8);
renderAll();
watch(randomAnswer());

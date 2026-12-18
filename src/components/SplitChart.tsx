import { useEffect, useRef, useState } from 'react';
import { PATTERNS, SOLVED, split } from '../solver/solver';
import { type Chart, fmt, lex } from '../app/Game';

// How a guess splits the answers: one bar per colour pattern, biggest group first.
export function SplitChart({ chart }: { chart: Chart | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);

  useEffect(() => {
    const onResize = () => setSize((s) => s + 1);
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  const counts = new Int32Array(PATTERNS);
  let bits = 0;
  let groups: number[] = [];
  if (chart && chart.base.length) {
    const [G, g] = lex.guessCodes(chart.word);
    bits = split(lex, G, g, chart.base, counts);
    groups = [...counts.keys()].filter((p) => counts[p]).sort((a, b) => counts[b] - counts[a] || a - b);
  }

  useEffect(() => {
    const el = canvas.current!;
    const style = getComputedStyle(document.documentElement);
    const css = (name: string) => style.getPropertyValue(name).trim();
    const dpr = devicePixelRatio || 1;
    const W = el.clientWidth, H = el.clientHeight;
    el.width = Math.round(W * dpr);
    el.height = Math.round(H * dpr);
    const x = el.getContext('2d')!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    if (!groups.length) return;
    const max = counts[groups[0]];
    const bw = W / Math.max(groups.length, 24);
    const gap = bw > 6 ? 2 : bw > 3 ? 1 : 0;
    groups.forEach((p, i) => {
      const h = Math.max(1.5, (counts[p] / max) * (H - 4));
      x.fillStyle = p === chart!.hit ? css('--spark') : p === SOLVED ? css('--forest') : css('--forest-moss');
      x.fillRect(i * bw, H - h, Math.max(1, bw - gap), h);
      if (p === chart!.hit) {
        x.strokeStyle = css('--ink');
        x.lineWidth = 1;
        x.strokeRect(i * bw + 0.5, H - h + 0.5, Math.max(1, bw - gap) - 1, h - 1);
      }
    });
  });

  let title = 'How a guess splits the answers';
  let note = '';
  if (chart && groups.length) {
    const n = chart.base.length;
    const max = counts[groups[0]];
    title = `How ${chart.word.toUpperCase()} splits ${fmt(n)} ${n === 1 ? 'word' : 'words'}`;
    note = `${fmt(groups.length)} ${groups.length === 1 ? 'group' : 'groups'}; the biggest has ${fmt(max)}. Worth ${bits.toFixed(2)} bits.`;
    if (chart.hit != null) note += ` The colours it got leave ${fmt(counts[chart.hit])} (highlighted).`;
  }

  return (
    <div data-size={size}>
      <p className="label">{title}</p>
      <canvas ref={canvas} className="chart" role="img" aria-labelledby="split-note" />
      <p className="note" id="split-note">{note}</p>
    </div>
  );
}

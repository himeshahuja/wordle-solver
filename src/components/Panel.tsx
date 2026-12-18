import { type Game, fmt, lex } from '../app/Game';
import { SplitChart } from './SplitChart';
import { Button } from '../design';

const SHOW = 40;

export function Panel({ game, onPick }: { game: Game; onPick: (word: string) => void }) {
  const n = game.cands.length;
  const pick = game.mode === 'solve';
  const { bench } = game;
  const hist = bench.result?.hist;
  const histMax = hist ? Math.max(...hist) : 1;

  return (
    <aside className="panel" aria-label="What the solver sees">
      <div className="left">
        <p className="left__n">
          <b>{fmt(n)}</b>{' '}
          <span>{game.fallback ? (n === 1 ? 'allowed word fits' : 'allowed words fit') : n === 1 ? 'answer left' : 'answers left'}</span>
        </p>
        <p className="muted">{n > 1 ? `${Math.log2(n).toFixed(2)} bits of uncertainty` : n === 1 ? 'No uncertainty left' : 'No word fits these colours'}</p>
      </div>

      <div>
        <p className="label">Best next guesses</p>
        <table className="ranks">
          <thead><tr><th scope="col">Guess</th><th scope="col">Bits</th><th scope="col">Could be it</th></tr></thead>
          <tbody>
            {game.ranks === null ? (
              <tr><td colSpan={3} className="wait">Scoring {fmt(lex.words.length)} guesses…</td></tr>
            ) : !game.ranks.length ? (
              <tr><td colSpan={3} className="wait">{n ? 'Nothing left to guess.' : 'No word fits these colours.'}</td></tr>
            ) : game.ranks.map((r, i) => (
              <tr key={r.word} className={i === 0 ? 'is-top' : ''}>
                <td>{pick ? <button type="button" className="pick" onClick={() => onPick(r.word)}>{r.word}</button> : r.word}</td>
                <td>{r.bits.toFixed(2)}</td>
                <td>{r.candidate ? <><i className="yes" aria-hidden="true" />1 in {fmt(n)}</> : <span className="muted">No</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SplitChart chart={game.chart} />

      <div>
        <p className="label">{game.fallback ? 'Not in the answer list. Allowed words that fit' : 'Still possible'}</p>
        <ul className="words">
          {[...game.cands.slice(0, SHOW)].map((i) => <li key={i}>{lex.words[i]}</li>)}
          {n > SHOW && <li className="more">+{fmt(n - SHOW)} more</li>}
        </ul>
      </div>

      <div className="bench">
        <Button type="button" variant="secondary" disabled={bench.running} onClick={() => game.runBench()}>
          {bench.result ? 'Run again' : 'Test on every answer'}
        </Button>
        {bench.running && <div className="progress"><i style={{ width: `${(bench.progress * 100).toFixed(1)}%` }} /></div>}
        {bench.result && !bench.running && hist && (
          <div>
            <ol className="hist">
              {hist.map((c, i) => (
                <li key={i} className={i === 6 ? 'lost' : undefined}>
                  <span>{i === 6 ? 'Lost' : i + 1}</span>
                  <i style={{ '--w': c / histMax } as React.CSSProperties} />
                  <b>{fmt(c)}</b>
                </li>
              ))}
            </ol>
            <p className="note">
              {bench.result.mean.toFixed(3)} guesses on average over all {fmt(lex.answerCount)} answers,{' '}
              {hist[6] ? `${fmt(hist[6])} lost` : 'none lost'}.{' '}
              Hardest: {bench.result.hardest[0].path.map((w) => w.toUpperCase()).join(' → ')}.{' '}
              Took {(bench.result.ms / 1000).toFixed(1)} s.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}

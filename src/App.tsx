import { useEffect, useReducer, useRef, useState } from 'react';
import { Game } from './app/Game';
import { Board } from './components/Board';
import { Panel } from './components/Panel';
import { Button, Paper } from './design';

export default function App() {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [game, setGame] = useState<Game | null>(null);
  const guessRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const g = new Game(rerender);
    setGame(g);
    g.start();
    return () => g.dispose();
  }, []);

  if (!game) return null;
  const solve = game.mode === 'solve';

  const pick = (word: string) => {
    game.setGuess(word);
    guessRef.current?.focus();
  };

  return (
    <Paper>
      <header className="bar">
        <div>
          <p className="label"><span className="label__mark" />Information theory</p>
          <h1>Wordle Solver</h1>
          <p className="sub">Each guess is the one whose colours are expected to tell us the most, measured in bits. Every bit halves the answers left.</p>
        </div>
        <a className="code-link" href="https://github.com/himeshahuja/wordle-solver" target="_blank" rel="noreferrer">Code</a>
      </header>

      <main className="layout">
        <section className="play" aria-label="Board">
          <div className="modes" role="tablist" aria-label="Mode">
            <button type="button" role="tab" aria-selected={!solve} onClick={() => game.setMode('watch')}>Watch it solve</button>
            <button type="button" role="tab" aria-selected={solve} onClick={() => { game.setMode('solve'); setTimeout(() => guessRef.current?.focus()); }}>Solve yours</button>
          </div>

          {!solve ? (
            <form className="controls" autoComplete="off" onSubmit={(e) => { e.preventDefault(); game.submitAnswer(); }}>
              <label className="field">
                <span className="label">Answer</span>
                <input className="word-input" maxLength={5} spellCheck={false} autoCapitalize="off" aria-describedby="status"
                  value={game.answerInput} onChange={(e) => game.typeAnswer(e.target.value)} />
              </label>
              <Button type="button" variant="secondary" onClick={() => game.random()}>Random</Button>
              <Button type="submit">Solve it</Button>
            </form>
          ) : (
            <>
              <form className="controls" autoComplete="off" onSubmit={(e) => { e.preventDefault(); game.enter(); }}>
                <label className="field">
                  <span className="label">Your guess</span>
                  <input ref={guessRef} className="word-input" maxLength={5} spellCheck={false} autoCapitalize="off" aria-describedby="hint"
                    value={game.guessInput} onChange={(e) => game.typeGuess(e.target.value)} />
                </label>
                <Button type="submit">Enter</Button>
                <Button type="button" variant="secondary" onClick={() => game.undo()}>Undo</Button>
                <Button type="button" variant="secondary" onClick={() => game.startOver()}>Start over</Button>
              </form>
              <p className="hint" id="hint">Type the word you played, then tap each tile until it matches your colours.</p>
            </>
          )}

          <Board game={game} />
          <p className="status" id="status" aria-live="polite">{game.status}</p>
        </section>

        <Panel game={game} onPick={pick} />
      </main>
    </Paper>
  );
}

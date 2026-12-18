import { LEN, SOLVED, toTiles, type Colour } from '../solver/solver';
import { type Game, bitsOf, fmt, gained } from '../app/Game';

const COLOUR = ['gray', 'yellow', 'green'] as const;

interface TileProps {
  letter: string;
  colour: Colour | null;
  k: number;
  flip?: boolean;
  ghost?: boolean;
  onClick?: () => void;
}

function Tile({ letter, colour, k, flip, ghost, onClick }: TileProps) {
  const cls = ['tile'];
  if (colour != null) cls.push(`tile--${COLOUR[colour]}`);
  if (flip) cls.push('tile--flip');
  if (ghost) cls.push('tile--ghost');
  if (letter && !ghost && colour == null) cls.push('tile--typed');
  const label = letter ? `${letter.toUpperCase()}${colour != null ? `, ${COLOUR[colour]}` : ''}` : 'empty';
  const props = { className: cls.join(' '), style: { '--k': k } as React.CSSProperties, 'aria-label': label };
  return onClick
    ? <button type="button" {...props} onClick={onClick}>{letter.toUpperCase()}</button>
    : <span {...props}>{letter.toUpperCase()}</span>;
}

export function Board({ game }: { game: Game }) {
  const rows: React.ReactNode[] = [];

  game.history.forEach((h, i) => {
    const tiles = toTiles(h.pattern);
    const flip = i === game.flip;
    rows.push(
      <li className="row" key={`h${i}`}>
        <span className="tiles">
          {[...h.word].map((c, k) => <Tile key={k} letter={c} colour={tiles[k]} k={k} flip={flip} />)}
        </span>
        <span className="meta">
          {h.pattern === SOLVED ? <span>Solved</span> : (
            <>
              <span>{h.bits.toFixed(2)} bits expected, {gained(h).toFixed(2)} gained</span>
              <span>{fmt(h.before)} → {fmt(h.after)} left</span>
            </>
          )}
        </span>
      </li>,
    );
  });

  if (game.mode === 'solve' && !game.solved) {
    const typed = game.guessInput;
    const ghost = !typed && game.ranks?.[0]?.word;
    const word = typed || ghost || '';
    const tiles = Array.from({ length: LEN }, (_, k) => (ghost
      ? <Tile key={k} letter={word[k]} colour={null} k={k} ghost />
      : <Tile key={k} letter={word[k] || ''} colour={word[k] ? game.tiles[k] : null} k={k}
          onClick={word[k] ? () => game.cycleTile(k) : undefined} />));
    let meta: React.ReactNode = null;
    if (typed.length === LEN && game.cands.length) meta = <span>{bitsOf(typed, game.cands).toFixed(2)} bits expected</span>;
    else if (ghost) meta = <span>Suggested</span>;
    rows.push(
      <li className="row row--active" key="active">
        <span className="tiles">{tiles}</span>
        <span className="meta">{meta}</span>
      </li>,
    );
  }

  while (rows.length < 6) {
    rows.push(
      <li className="row" key={`e${rows.length}`}>
        <span className="tiles">{Array.from({ length: LEN }, (_, k) => <span className="tile" key={k} />)}</span>
        <span className="meta" />
      </li>,
    );
  }

  return <ol className="board" aria-label="Guesses">{rows}</ol>;
}

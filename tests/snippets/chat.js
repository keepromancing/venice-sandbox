// A chat about a tic-tac-toe game, the way a model answers: the program, and pieces of it quoted
// in the explanation around it.
const { code } = require('./code');
const unlabelled = require('./unlabelled');

const piece = (name) => unlabelled.find(([title]) => title === name)[3];

const game = code`
import { useEffect, useMemo, useState } from 'react';

type Player = 'X' | 'O';
type Cell = Player | null;
type Board = Cell[];
type Outcome = { mark: Player | 'D'; line: number[] };
type ScoreKey = 'X' | 'O' | 'D';

const HUMAN: Player = 'X';
const CPU: Player = 'O';

const LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function winnerOf(b: Board): Outcome | null {
  for (const line of LINES) {
    const [a, c, d] = line;
    if (b[a] !== null && b[a] === b[c] && b[a] === b[d]) {
      return { mark: b[a] as Player, line };
    }
  }
  return b.every((v) => v !== null) ? { mark: 'D', line: [] } : null;
}

function minimax(b: Board, turn: Player, depth: number): number {
  const o = winnerOf(b);
  if (o) return o.mark === CPU ? 10 - depth : o.mark === HUMAN ? depth - 10 : 0;
  const scores = b.flatMap((v, i) => {
    if (v !== null) return [];
    const next = b.slice();
    next[i] = turn;
    return [minimax(next, turn === CPU ? HUMAN : CPU, depth + 1)];
  });
  return turn === CPU ? Math.max(...scores) : Math.min(...scores);
}

function bestMove(b: Board, me: Player): number {
  let best = -Infinity;
  let picks: number[] = [];
  b.forEach((v, i) => {
    if (v !== null) return;
    const next = b.slice();
    next[i] = me;
    const score = minimax(next, me === CPU ? HUMAN : CPU, 1);
    if (score > best) { best = score; picks = [i]; } else if (score === best) picks.push(i);
  });
  return picks[Math.floor(Math.random() * picks.length)];
}

export default function TicTacToe() {
  const [board, setBoard] = useState<Board>(Array(9).fill(null));
  const [turn, setTurn] = useState<Player>(HUMAN);
  const [vsCpu, setVsCpu] = useState(true);
  const [scores, setScores] = useState<Record<ScoreKey, number>>({ X: 0, O: 0, D: 0 });
  const over = useMemo(() => winnerOf(board), [board]);

  useEffect(() => {
    if (!vsCpu || over || turn !== CPU) return;
    const id = setTimeout(() => play(bestMove(board, CPU)), 300);
    return () => clearTimeout(id);
  }, [board, turn, vsCpu, over]);

  const play = (i: number) => {
    if (board[i] !== null || over) return;
    const next = board.slice();
    next[i] = turn;
    setBoard(next);
    setTurn(turn === 'X' ? 'O' : 'X');
    const o = winnerOf(next);
    if (o) setScores((s) => ({ ...s, [o.mark]: s[o.mark] + 1 }));
  };

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn(HUMAN);
  };

  const status = over
    ? over.mark === 'D' ? 'Draw' : \`\${over.mark} wins\`
    : turn === HUMAN ? 'Your move (X)' : 'Thinking...';

  return (
    <div className="ttt">
      <style>{\`.ttt{margin:24px 0;padding:16px;border-radius:16px;background:#15171b;color:#eee;font-family:system-ui;box-shadow:0 8px 30px rgba(0,0,0,.4)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.cell{aspect-ratio:1;border:0;border-radius:10px;background:#22262e;color:#fff;font-size:40px}
.row{display:flex;gap:8px;margin-top:12px}.row button{flex:1;padding:10px;border:0;border-radius:8px;background:#2d3340;color:#eee}\`}</style>
      <h2>Tic-Tac-Toe</h2>
      <div className="grid">
        {board.map((mark, i) => (
          <button key={i} className="cell" aria-label={\`cell \${i}\`} onClick={() => play(i)}>{mark}</button>
        ))}
      </div>
      <p>{status}</p>
      <p>X: <b>{scores.X}</b> O: <b>{scores.O}</b> Draws: <b>{scores.D}</b></p>
      <div className="row">
        <button onClick={reset}>New round</button>
        <button onClick={() => { setVsCpu((v) => !v); reset(); }}>Mode: {vsCpu ? 'vs CPU' : '2 players'}</button>
      </div>
    </div>
  );
}`;

const page = '<!DOCTYPE html>\n<html><head><title>Tic-Tac-Toe</title></head><body><h1>Tic-Tac-Toe</h1></body></html>';

exports.blocks = [
  { label: 'js', code: piece('win lines and a helper') },
  { label: 'bash', code: 'npm create vite@latest ttt' },
  { label: 'html', code: page },
  { label: 'tsx', code: piece('types only') },
  { label: 'tsx', code: piece('state with a type') },
  { label: 'tsx', code: piece('useEffect with a timer') },
  { label: 'tsx', code: piece('useEffect with localStorage') },
  { label: 'tsx', code: piece('handler with types') },
  { label: 'tsx', code: piece('board.map in braces') },
  { label: 'tsx', code: piece('setter, one line') },
  { label: 'tsx', code: game },
];

// Which of them run on their own, counted from 1
exports.programs = [3, 11];

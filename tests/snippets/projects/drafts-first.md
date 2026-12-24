project: 7 engine.ts, 8 styles.ts, 9 Cell.tsx, 10 Board.tsx, 11 Controls.tsx, 12 TicTacToe.tsx, 13 index.ts
---
<think>
The game has to be split into files: engine, components, styles. Only React, no other packages.

- `engine.ts` has the types, WIN_LINES, evaluate, minimax and chooseMove
- `TicTacToe.tsx` is the main component, with `Board.tsx`, `Cell.tsx` and `Controls.tsx`
- `styles.ts` has the style objects

engine.ts:

```ts
export type Player = 'X' | 'O';
export type CellValue = Player | null;
export type Board = CellValue[];
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Mode = 'two-player' | 'cpu';

export type GameResult =
  | { status: 'playing' }
  | { status: 'won'; winner: Player; line: number[] }
  | { status: 'draw' };

export const HUMAN: Player = 'X';
export const CPU: Player = 'O';
export const BOARD_SIZE = 9;

export const WIN_LINES = [...];

export const EMPTY_BOARD: Board = Array(9).fill(null);
```

Hmm, `EMPTY_BOARD` as a shared array is risky. I'll use a factory: `createEmptyBoard()`.

Cell.tsx:

```tsx
import type { CSSProperties, ReactElement } from 'react';
import { PLAYER_COLORS, CELL_BASE } from './styles';
import type { CellValue } from './engine';

type CellProps = {
  value: CellValue;
  index: number;
  isWinning: boolean;
  disabled: boolean;
  onSelect: (index: number) => void;
};
```

Board.tsx maps the cells, Controls.tsx has the buttons, TicTacToe.tsx has the state and the effect. Now all of it.

Cell.tsx:

```tsx
import type { CellValue } from './engine';
import { cellStyle } from './styles';

type CellProps = {
  value: CellValue;
  index: number;
  isWinning: boolean;
  disabled: boolean;
  onSelect: (index: number) => void;
};

export default function Cell({ value, index, isWinning, disabled, onSelect }: CellProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      disabled={disabled}
      aria-label={`Cell ${index + 1}`}
      style={cellStyle(value, isWinning, disabled)}
    >
      {value}
    </button>
  );
}
```

Board.tsx:

```tsx
import Cell from './Cell';
import type { Board as BoardState } from './engine';
import { boardStyle } from './styles';

type BoardProps = {
  board: BoardState;
  winningLine: number[] | null;
  disabled: boolean;
  onSelect: (index: number) => void;
};

export default function Board({ board, winningLine, disabled, onSelect }: BoardProps) {
  return (
    <div style={boardStyle}>
      {board.map((value, index) => (
        <Cell
          key={index}
          index={index}
          value={value}
          isWinning={winningLine?.includes(index) ?? false}
          disabled={disabled || value !== null}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
```

Controls.tsx:

```tsx
import type { Difficulty, Mode } from './engine';
import { activeButtonStyle, buttonStyle, toolbarStyle } from './styles';

type ControlsProps = {
  mode: Mode;
  difficulty: Difficulty;
  onModeChange: (mode: Mode) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onUndo: () => void;
  onReset: () => void;
};

export default function Controls({ mode, difficulty, onModeChange, onDifficultyChange, onUndo, onReset }: ControlsProps) {
  return (
    <>
      <div style={toolbarStyle}>
        <button type="button" onClick={() => onModeChange('two-player')} style={mode === 'two-player' ? activeButtonStyle : buttonStyle}>
          2 Players
        </button>
        <button type="button" onClick={() => onModeChange('cpu')} style={mode === 'cpu' ? activeButtonStyle : buttonStyle}>
          vs Computer
        </button>
      </div>
      {mode === 'cpu' && (
        <div style={toolbarStyle}>
          {(['easy', 'medium', 'hard'] as const).map((level) => (
            <button key={level} type="button" onClick={() => onDifficultyChange(level)} style={level === difficulty ? activeButtonStyle : buttonStyle}>
              {level}
            </button>
          ))}
        </div>
      )}
      <div style={toolbarStyle}>
        <button type="button" onClick={onUndo} style={buttonStyle}>Undo</button>
        <button type="button" onClick={onReset} style={buttonStyle}>Reset</button>
      </div>
    </>
  );
}
```

That works. An `index.ts` that exports everything is optional, maybe helpful.
</think>

Here's the split. Seven files, React only, no CSS loader required — all styling lives in `styles.ts` as `CSSProperties` objects.

```
src/game/
  engine.ts       pure logic, zero React
  styles.ts       style objects + color constants
  Cell.tsx        one square
  Board.tsx       the 3x3 grid
  Controls.tsx    mode / difficulty / undo / reset
  TicTacToe.tsx   state, CPU effect, composition
  index.ts        barrel re-export
```

**`engine.ts`**

```ts
export type Player = 'X' | 'O';
export type CellValue = Player | null;
export type Board = CellValue[];
export type Difficulty = 'easy' | 'medium' | 'hard';
export type GameMode = 'two-player' | 'cpu';

export type WinLine = readonly [number, number, number];

export type GameResult =
  | { status: 'playing' }
  | { status: 'won'; winner: Player; line: WinLine }
  | { status: 'draw' };

export const HUMAN: Player = 'X';
export const CPU: Player = 'O';
export const CELL_COUNT = 9;

export const WIN_LINES: readonly WinLine[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createEmptyBoard(): Board {
  return Array<CellValue>(CELL_COUNT).fill(null);
}

export function otherPlayer(player: Player): Player {
  return player === 'X' ? 'O' : 'X';
}

/** Derive the active player from the board so undo can never desync the turn. */
export function getTurn(board: Board): Player {
  let x = 0;
  let o = 0;
  for (const cell of board) {
    if (cell === 'X') x += 1;
    else if (cell === 'O') o += 1;
  }
  return x === o ? 'X' : 'O';
}

export function evaluate(board: Board): GameResult {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const first = board[a] ?? null;
    if (first !== null && first === board[b] && first === board[c]) {
      return { status: 'won', winner: first, line };
    }
  }
  return board.every((cell) => cell !== null)
    ? { status: 'draw' }
    : { status: 'playing' };
}

export function availableMoves(board: Board): number[] {
  const moves: number[] = [];
  for (let i = 0; i < board.length; i += 1) {
    if ((board[i] ?? null) === null) moves.push(i);
  }
  return moves;
}

/** Immutable move application. Boards are never mutated in place. */
export function applyMove(board: Board, index: number, player: Player): Board {
  const next = board.slice();
  next[index] = player;
  return next;
}

type ScoredMove = { move: number; score: number };

const NO_MOVE = -1;

/**
 * Negamax-flavoured minimax with depth weighting, scored from the CPU's view.
 * `10 - depth` makes the CPU win as fast as possible; `depth - 10` makes it
 * lose as slowly as possible.
 */
function minimax(board: Board, playerToMove: Player, depth: number): ScoredMove {
  const result = evaluate(board);

  if (result.status === 'won') {
    return {
      move: NO_MOVE,
      score: result.winner === CPU ? 10 - depth : depth - 10,
    };
  }
  if (result.status === 'draw') {
    return { move: NO_MOVE, score: 0 };
  }

  const maximizing = playerToMove === CPU;
  let best: ScoredMove = {
    move: NO_MOVE,
    score: maximizing ? -Infinity : Infinity,
  };

  for (const move of availableMoves(board)) {
    const next = applyMove(board, move, playerToMove);
    const { score } = minimax(next, otherPlayer(playerToMove), depth + 1);

    if (maximizing ? score > best.score : score < best.score) {
      best = { move, score };
    }
  }

  return best;
}

export function chooseMove(board: Board, difficulty: Difficulty): number | null {
  const moves = availableMoves(board);
  if (moves.length === 0) return null;

  const pickRandom = (): number => moves[Math.floor(Math.random() * moves.length)] ?? 0;

  if (difficulty === 'easy') return pickRandom();
  if (difficulty === 'medium' && Math.random() < 0.35) return pickRandom();

  const { move } = minimax(board, CPU, 0);
  return move >= 0 ? move : pickRandom();
}
```

**`styles.ts`**

```ts
import type { CSSProperties } from 'react';
import type { CellValue, Player } from './engine';

export const COLORS = {
  ink: '#111827',
  muted: '#94a3b8',
  board: '#0f172a',
  cell: '#ffffff',
  winningCell: '#fde68a',
  border: '#cbd5e1',
  surface: '#ffffff',
  onDark: '#ffffff',
} as const;

export const PLAYER_COLORS: Record<Player, string> = {
  X: '#2563eb',
  O: '#dc2626',
};

export const containerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 16,
  fontFamily: 'system-ui, sans-serif',
};

export const titleStyle: CSSProperties = {
  margin: 0,
  fontSize: 22,
};

export const statusStyle: CSSProperties = {
  margin: 0,
  fontSize: 18,
  fontWeight: 600,
};

export const toolbarStyle: CSSProperties = {
  display: 'flex',
  gap: 8,
};

export const buttonStyle: CSSProperties = {
  padding: '8px 14px',
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 8,
  border: `1px solid ${COLORS.border}`,
  background: COLORS.surface,
  color: COLORS.ink,
  cursor: 'pointer',
};

export const activeButtonStyle: CSSProperties = {
  ...buttonStyle,
  background: COLORS.board,
  border: `1px solid ${COLORS.board}`,
  color: COLORS.onDark,
};

export const disabledButtonStyle: CSSProperties = {
  ...buttonStyle,
  cursor: 'default',
  opacity: 0.5,
};

export const boardStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 88px)',
  gridTemplateRows: 'repeat(3, 88px)',
  gap: 8,
  padding: 8,
  background: COLORS.board,
  borderRadius: 12,
};

export function getStatusStyle(color: string): CSSProperties {
  return { ...statusStyle, color };
}

export function getCellStyle(
  cell: CellValue,
  isWinning: boolean,
  disabled: boolean,
): CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 44,
    fontWeight: 700,
    lineHeight: 1,
    cursor: disabled ? 'default' : 'pointer',
    borderRadius: 8,
    border: 'none',
    background: isWinning ? COLORS.winningCell : COLORS.cell,
    color: cell ? PLAYER_COLORS[cell] : COLORS.muted,
    transition: 'background 120ms ease',
  };
}
```

**`Cell.tsx`**

```tsx
import type { ReactElement } from 'react';
import type { CellValue } from './engine';
import { getCellStyle } from './styles';

export type CellProps = {
  index: number;
  value: CellValue;
  isWinning: boolean;
  disabled: boolean;
  onPlay: (index: number) => void;
};

export default function Cell({
  index,
  value,
  isWinning,
  disabled,
  onPlay,
}: CellProps): ReactElement {
  return (
    <button
      type="button"
      onClick={() => onPlay(index)}
      disabled={disabled}
      aria-label={`Cell ${index + 1}${value ? `, ${value}` : ', empty'}`}
      style={getCellStyle(value, isWinning, disabled)}
    >
      {value ?? ''}
    </button>
  );
}
```

**`Board.tsx`**

```tsx
import type { ReactElement } from 'react';
import Cell from './Cell';
import type { Board as BoardState, WinLine } from './engine';
import { boardStyle } from './styles';

export type BoardProps = {
  board: BoardState;
  winningLine: WinLine | null;
  locked: boolean;
  onPlay: (index: number) => void;
};

export default function Board({
  board,
  winningLine,
  locked,
  onPlay,
}: BoardProps): ReactElement {
  return (
    <div style={boardStyle} role="grid" aria-label="Tic-tac-toe board">
      {board.map((value, index) => (
        <Cell
          key={index}
          index={index}
          value={value}
          isWinning={winningLine?.includes(index) ?? false}
          disabled={locked || value !== null}
          onPlay={onPlay}
        />
      ))}
    </div>
  );
}
```

**`Controls.tsx`**

```tsx
import type { ReactElement } from 'react';
import type { Difficulty, GameMode } from './engine';
import {
  activeButtonStyle,
  buttonStyle,
  disabledButtonStyle,
  toolbarStyle,
} from './styles';

const MODES: readonly { value: GameMode; label: string }[] = [
  { value: 'two-player', label: '2 Players' },
  { value: 'cpu', label: 'vs Computer' },
];

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export type ControlsProps = {
  mode: GameMode;
  difficulty: Difficulty;
  canUndo: boolean;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onUndo: () => void;
  onReset: () => void;
};

export default function Controls({
  mode,
  difficulty,
  canUndo,
  onModeChange,
  onDifficultyChange,
  onUndo,
  onReset,
}: ControlsProps): ReactElement {
  return (
    <>
      <div style={toolbarStyle}>
        {MODES.map((option) => {
          const isActive = mode === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onModeChange(option.value)}
              aria-pressed={isActive}
              style={isActive ? activeButtonStyle : buttonStyle}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {mode === 'cpu' && (
        <div style={toolbarStyle}>
          {DIFFICULTIES.map((level) => {
            const isActive = difficulty === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => onDifficultyChange(level)}
                aria-pressed={isActive}
                style={isActive ? activeButtonStyle : buttonStyle}
              >
                {capitalize(level)}
              </button>
            );
          })}
        </div>
      )}

      <div style={toolbarStyle}>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          style={canUndo ? buttonStyle : disabledButtonStyle}
        >
          Undo
        </button>
        <button type="button" onClick={onReset} style={buttonStyle}>
          Reset
        </button>
      </div>
    </>
  );
}
```

**`TicTacToe.tsx`**

```tsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import Board from './Board';
import Controls from './Controls';
import {
  CPU,
  HUMAN,
  applyMove,
  chooseMove,
  createEmptyBoard,
  evaluate,
  getTurn,
} from './engine';
import type {
  Board as BoardState,
  Difficulty,
  GameMode,
  GameResult,
  Player,
} from './engine';
import {
  COLORS,
  PLAYER_COLORS,
  containerStyle,
  getStatusStyle,
  titleStyle,
} from './styles';

const CPU_DELAY_MS = 350;

/** Shared reading-only blank board; boards are never mutated, so this is safe. */
const BLANK_BOARD = createEmptyBoard();

function describeStatus(result: GameResult, mode: GameMode, turn: Player): string {
  if (result.status === 'won') {
    if (mode === 'cpu') {
      return result.winner === HUMAN ? 'You win!' : 'Computer wins.';
    }
    return `${result.winner} wins!`;
  }
  if (result.status === 'draw') return "It's a draw.";
  if (mode === 'cpu') {
    return turn === HUMAN ? 'Your turn' : 'Computer is thinking…';
  }
  return `${turn}'s turn`;
}

export default function TicTacToe(): ReactElement {
  const [mode, setMode] = useState<GameMode>('cpu');
  const [difficulty, setDifficulty] = useState<Difficulty>('hard');
  const [history, setHistory] = useState<BoardState[]>(() => [BLANK_BOARD]);

  const board = history[history.length - 1] ?? BLANK_BOARD;
  const turn = useMemo(() => getTurn(board), [board]);
  const result = useMemo(() => evaluate(board), [board]);

  const isCpuTurn = mode === 'cpu' && turn === CPU;

  useEffect(() => {
    if (!isCpuTurn) return;
    if (result.status !== 'playing') return;

    const timer = window.setTimeout(() => {
      const move = chooseMove(board, difficulty);
      if (move === null) return;

      setHistory((prev) => {
        const latest = prev[prev.length - 1];
        if (!latest || latest[move] !== null) return prev;
        return [...prev, applyMove(latest, move, CPU)];
      });
    }, CPU_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [board, difficulty, isCpuTurn, result.status]);

  const handlePlay = useCallback(
    (index: number): void => {
      if (result.status !== 'playing') return;
      if (isCpuTurn) return;
      if (board[index] !== null) return;

      setHistory((prev) => [...prev, applyMove(board, index, turn)]);
    },
    [board, isCpuTurn, result.status, turn],
  );

  const handleUndo = useCallback((): void => {
    setHistory((prev) => {
      if (prev.length <= 1) return prev;

      let next = prev.slice(0, -1);
      const latest = next[next.length - 1];

      // Stepping back into the CPU's turn would just make it replay, so step back again.
      if (mode === 'cpu' && latest && next.length > 1 && getTurn(latest) === CPU) {
        next = next.slice(0, -1);
      }

      return next;
    });
  }, [mode]);

  const handleModeChange = useCallback((nextMode: GameMode): void => {
    setMode(nextMode);
    setHistory([BLANK_BOARD]);
  }, []);

  const handleReset = useCallback((): void => {
    setHistory([BLANK_BOARD]);
  }, []);

  const winningLine = result.status === 'won' ? result.line : null;
  const statusText = describeStatus(result, mode, turn);
  const statusColor =
    result.status === 'won' ? PLAYER_COLORS[result.winner] : COLORS.ink;

  return (
    <div style={containerStyle}>
      <h2 style={titleStyle}>Tic-Tac-Toe</h2>

      <Controls
        mode={mode}
        difficulty={difficulty}
        canUndo={history.length > 1 && !isCpuTurn}
        onModeChange={handleModeChange}
        onDifficultyChange={setDifficulty}
        onUndo={handleUndo}
        onReset={handleReset}
      />

      <p style={getStatusStyle(statusColor)}>{statusText}</p>

      <Board
        board={board}
        winningLine={winningLine}
        locked={result.status !== 'playing' || isCpuTurn}
        onPlay={handlePlay}
      />
    </div>
  );
}
```

**`index.ts`**

```ts
export { default } from './TicTacToe';
export { default as TicTacToe } from './TicTacToe';
export { default as Board } from './Board';
export { default as Cell } from './Cell';
export { default as Controls } from './Controls';
export * from './engine';
```

Notes on the boundaries:

1. **`engine.ts` has no React import at all.** Every function is pure and takes a board + returns a new value, so you can unit-test the whole game (and the AI) without a renderer.
2. **Turn is derived in the engine** via `getTurn`, not stored in state — undo can withdraw a move without leaving the turn pointer pointing at the wrong player.
3. **The CPU effect depends on `isCpuTurn` and `result.status`,** and its state update re-reads `prev[prev.length - 1]` inside the setter, so a stale closure can't write an O onto a board that Undo already replaced.
4. **`locked` is a single boolean** computed in `TicTacToe.tsx` and handed to `Board`, rather than each `Cell` knowing about game state — the board stays dumb and the rules stay in one place.
5. **`styles.ts` returns `CSSProperties` objects**, so there's no CSS file to import and nothing to configure. If you'd rather use real CSS, the class hooks (`containerStyle` → `.container`, etc.) map over 1:1.

If your sandbox only evaluates a single module, paste the seven blocks into one file in that order and drop the `./engine`, `./styles`, `./Board`, `./Cell`, `./Controls` import lines. Want a `useTicTacToe` hook extracted so the component file is purely presentational?

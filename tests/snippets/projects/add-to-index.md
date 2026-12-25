project: 1 src/engine.ts, 2 src/components/Board.tsx, 3 src/components/index.ts, 4 src/App.tsx
project: 1 src/engine.ts, 2 src/components/Board.tsx, 5 src/components/Scoreboard.tsx, 6 src/App.tsx, 7 src/components/index.ts
---
Here's the game, split into files.

**`src/engine.ts`**

```ts
export type Player = 'X' | 'O';

export const other = (player: Player): Player => (player === 'X' ? 'O' : 'X');
```

**`src/components/Board.tsx`**

```tsx
import type { Player } from '../engine';

type BoardProps = { turn: Player; onMove: () => void };

export default function Board({ turn, onMove }: BoardProps) {
  return <button onClick={onMove}>{turn} moves</button>;
}
```

**`src/components/index.ts`**

```ts
export { default as Board } from './Board';
export { other } from '../engine';
export type { Player } from '../engine';
```

**`src/App.tsx`**

```tsx
import { useState } from 'react';
import { Board, other, type Player } from './components';

export default function App() {
  const [turn, setTurn] = useState<Player>('X');
  return <Board turn={turn} onMove={() => setTurn(other(turn))} />;
}
```
=====
Only these files change. Everything else stays as it is.

**`src/components/Scoreboard.tsx`** (new)

```tsx
export default function Scoreboard({ moves }: { moves: number }) {
  return <p className="score">Moves so far: {moves}</p>;
}
```

**`src/App.tsx`**

```tsx
import { useState } from 'react';
import { Board, Scoreboard, other, type Player } from './components';

export default function App() {
  const [turn, setTurn] = useState<Player>('X');
  const [moves, setMoves] = useState(0);

  function handleMove() {
    setTurn(other(turn));
    setMoves(moves + 1);
  }

  return (
    <main>
      <Scoreboard moves={moves} />
      <Board turn={turn} onMove={handleMove} />
    </main>
  );
}
```

**`src/components/index.ts`** (add one line)

```ts
// ...existing exports
export { default as Scoreboard } from './Scoreboard';
```

Want the score to survive a reload?

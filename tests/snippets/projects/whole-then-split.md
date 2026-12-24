project: 2 Square.jsx, 3 Board.jsx, 4 Game.jsx
---
Everything in one file first:

```jsx
import { useState } from 'react';

function Square({ value, onClick }) {
  return <button className="square" onClick={onClick}>{value}</button>;
}

function Board({ squares, play }) {
  return <div>{squares.map((value, i) => <Square key={i} value={value} onClick={() => play(i)} />)}</div>;
}

export default function Game() {
  const [squares, setSquares] = useState(Array(9).fill('-'));
  const play = (i) => setSquares(squares.map((value, k) => (k === i ? 'X' : value)));
  return <Board squares={squares} play={play} />;
}
```

If it grows, split it up. The square:

```jsx
export default function Square({ value, onClick }) {
  return <button className="square" onClick={onClick}>{value}</button>;
}
```

The board:

```jsx
import Square from './Square';

export default function Board({ squares, play }) {
  return <div>{squares.map((value, i) => <Square key={i} value={value} onClick={() => play(i)} />)}</div>;
}
```

And the game:

```jsx
import { useState } from 'react';
import Board from './Board';

export default function Game() {
  const [squares, setSquares] = useState(Array(9).fill('-'));
  const play = (i) => setSquares(squares.map((value, k) => (k === i ? 'X' : value)));
  return <Board squares={squares} play={play} />;
}
```

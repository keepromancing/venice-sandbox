project: 2 src/main.jsx, 3 src/App.jsx, 4 src/components/Board.jsx, 5 src/components/Square.jsx, 6 src/utils/winner.js, 7 src/App.css
---
Let's split the game into small components. First create the project:

```bash
npm create vite@latest tic-tac-toe -- --template react
cd tic-tac-toe
npm install
```

**src/main.jsx**

```jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```

**src/App.jsx**

```jsx
import { useState } from 'react';
import Board from './components/Board';
import { calculateWinner } from './utils/winner';
import './App.css';

export default function App() {
  const [squares, setSquares] = useState(Array(9).fill(null));
  const [xIsNext, setXIsNext] = useState(true);
  const winner = calculateWinner(squares);

  function handleClick(i) {
    if (squares[i] || winner) return;
    const next = squares.slice();
    next[i] = xIsNext ? 'X' : 'O';
    setSquares(next);
    setXIsNext(!xIsNext);
  }

  return (
    <div className="game">
      <h1>Tic Tac Toe</h1>
      <p className="status">{winner ? `Winner: ${winner}` : `Next player: ${xIsNext ? 'X' : 'O'}`}</p>
      <Board squares={squares} onSquareClick={handleClick} />
    </div>
  );
}
```

**src/components/Board.jsx**

```jsx
import Square from './Square';

export default function Board({ squares, onSquareClick }) {
  return (
    <div className="board">
      {squares.map((value, i) => (
        <Square key={i} value={value} onClick={() => onSquareClick(i)} />
      ))}
    </div>
  );
}
```

**src/components/Square.jsx**

```jsx
export default function Square({ value, onClick }) {
  return (
    <button className="square" onClick={onClick}>
      {value}
    </button>
  );
}
```

**src/utils/winner.js**

```js
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function calculateWinner(squares) {
  for (const [a, b, c] of LINES) {
    if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c]) {
      return squares[a];
    }
  }
  return null;
}
```

**src/App.css**

```css
.board {
  display: grid;
  grid-template-columns: repeat(3, 60px);
}

.square {
  width: 60px;
  height: 60px;
  font-size: 24px;
  color: rgb(1, 2, 3);
}
```

Run it with:

```bash
npm run dev
```

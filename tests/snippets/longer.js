// Longer React snippets, in the style that chat models write.
// [name, label, code, what to do in the preview first, check]
const { code } = require('./code');

const shows = (pattern) => (preview) => pattern.test(preview.root || preview.text);

module.exports = [
  ['todo app', 'jsx', code`
import React, { useState, useEffect, useRef } from 'react';

// Simple todo list
const TodoItem = ({ todo, onToggle, onDelete }) => (
  <li className={\`flex items-center gap-2 p-2 \${todo.done ? 'line-through' : ''}\`}>
    <input type="checkbox" checked={todo.done} onChange={() => onToggle(todo.id)} />
    <span>{todo.text}</span>
    <button onClick={() => onDelete(todo.id)}>✕</button>
  </li>
);

export default function TodoApp() {
  const [todos, setTodos] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('todos')) ?? [{ id: 1, text: 'First', done: false }];
    } catch {
      return [];
    }
  });
  const [text, setText] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('todos', JSON.stringify(todos));
  }, [todos]);

  const add = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setTodos((prev) => [...prev, { id: Date.now(), text, done: false }]);
    setText('');
    inputRef.current?.focus();
  };

  return (
    // main container
    <div className="max-w-md mx-auto p-4">
      <h1 className="text-2xl font-bold">Todos ({todos.length})</h1>
      <form onSubmit={add}>
        <input id="new" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} />
        <button id="add" type="submit">Add</button>
      </form>
      {/* list */}
      <ul>
        {todos.map((t) => (
          <TodoItem
            key={t.id}
            todo={t}
            onToggle={(id) => setTodos(todos.map((x) => (x.id === id ? { ...x, done: !x.done } : x)))}
            onDelete={(id) => setTodos(todos.filter((x) => x.id !== id))}
          />
        ))}
      </ul>
    </div>
  );
}`, async (f) => { await f.fill('#new', 'Second'); await f.click('#add'); }, shows(/Todos \(2\)[\s\S]*First[\s\S]*Second/)],

  ['typed counter with reducer', 'tsx', code`
import React, { useReducer, type Dispatch } from 'react';

type State = { count: number; step: number };
type Action =
  | { type: 'inc' }
  | { type: 'setStep'; payload: number };

const initial: State = { count: 0, step: 5 };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'inc':
      return { ...state, count: state.count + state.step };
    case 'setStep':
      return { ...state, step: action.payload };
    default: {
      const _never: never = action;
      return state;
    }
  }
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  dispatch: Dispatch<Action>;
}

const Inc: React.FC<ButtonProps> = ({ dispatch, children, ...rest }) => (
  <button {...rest} onClick={() => dispatch({ type: 'inc' })}>
    {children}
  </button>
);

const Counter: React.FC = () => {
  const [state, dispatch] = useReducer(reducer, initial);
  return (
    <section>
      <output>{state.count.toFixed(1)}</output>
      <Inc dispatch={dispatch} id="inc">+{state.step}</Inc>
    </section>
  );
};

export default Counter;`, async (f) => { await f.click('#inc'); await f.click('#inc'); }, shows(/10\.0/)],

  ['tic-tac-toe, no exports, mounts itself', 'jsx', code`
const { useState } = React;

function Square({ value, onClick }) {
  return <button className="sq" onClick={onClick}>{value || '-'}</button>;
}

function Board() {
  const [cells, setCells] = useState(Array(9).fill(null));
  const [xNext, setXNext] = useState(true);
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const winner = lines.map(([a,b,c]) => cells[a] && cells[a] === cells[b] && cells[a] === cells[c] ? cells[a] : null).find(Boolean);
  const play = (i) => {
    if (cells[i] || winner) return;
    const next = cells.slice();
    next[i] = xNext ? 'X' : 'O';
    setCells(next);
    setXNext(!xNext);
  };
  return (
    <div>
      <p>{winner ? \`Winner: \${winner}\` : \`Next: \${xNext ? 'X' : 'O'}\`}</p>
      {cells.map((c, i) => <Square key={i} value={c} onClick={() => play(i)} />)}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<Board />);`, async (f) => { for (const i of [0, 3, 1, 4, 2]) await f.locator('.sq').nth(i).click(); }, shows(/Winner: X/)],

  ['context, custom hook, class error boundary of its own', 'jsx', code`
import React, { createContext, useContext, useMemo, useState, Component } from 'react';

const ThemeContext = createContext(null);
const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};

class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() { return this.state.error ? <em>own boundary: {this.state.error.message}</em> : this.props.children; }
}

const Broken = () => { throw new Error('inner'); };

function ThemeProvider({ children }) {
  const [dark, setDark] = useState(false);
  const value = useMemo(() => ({ dark, toggle: () => setDark((d) => !d) }), [dark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function Panel() {
  const { dark, toggle } = useTheme();
  return <button id="t" onClick={toggle}>{dark ? 'dark' : 'light'}</button>;
}

export default function App() {
  return (
    <ThemeProvider>
      <Panel />
      <Boundary><Broken /></Boundary>
    </ThemeProvider>
  );
}`, async (f) => { await f.click('#t'); }, (preview) => /dark/.test(preview.root) && /own boundary: inner/.test(preview.root) && !/hit an error/.test(preview.text)],

  ['timer with cleanup and arrow component', 'jsx', code`
import { useEffect, useState } from "react";

const Stopwatch = () => {
  const [ms, setMs] = useState(0);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const started = performance.now() - ms;
    const id = setInterval(() => setMs(Math.round(performance.now() - started)), 30);
    return () => clearInterval(id);
  }, [running]);

  return (
    <div style={{ fontFamily: "monospace", fontSize: 24 }}>
      {(ms / 1000).toFixed(2)}s
      <button onClick={() => setRunning((r) => !r)}>{running ? "Stop" : "Start"}</button>
    </div>
  );
};

export default Stopwatch;`, async (f) => { await new Promise((r) => setTimeout(r, 300)); await f.click('button'); }, (preview) => /Start/.test(preview.root) && !/^0\.00/.test(preview.root)],

  ['dashboard that needs recharts', 'jsx', code`
import React from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts';

const data = [{ name: 'Jan', v: 4 }, { name: 'Feb', v: 7 }];

export default function Dashboard() {
  return (
    <LineChart width={400} height={200} data={data}>
      <XAxis dataKey="name" />
      <YAxis />
      <Tooltip />
      <Line dataKey="v" />
    </LineChart>
  );
}`, null, (preview) => /needs the "recharts" package/.test(preview.text)],

  ['shadcn-style imports with an alias path', 'tsx', code`
"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function LoginForm({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex", className)} {...props}>
      <Button type="submit">Login</Button>
    </div>
  )
}`, null, (preview) => /needs "@\/lib\/utils", and no code block in this chat fits that name/.test(preview.text)],

  ['React 19 hook', 'jsx', code`
import { useOptimistic, useState } from 'react';

export default function Likes() {
  const [likes] = useState(1);
  const [shown] = useOptimistic(likes);
  return <p>{shown}</p>;
}`, null, (preview) => /useOptimistic/.test(preview.text) && /18\.3\.1/.test(preview.text)],

  ['component that needs props', 'jsx', code`
export default function UserCard({ user, onSelect }) {
  return (
    <article onClick={() => onSelect(user.id)}>
      <h2>{user.name}</h2>
    </article>
  );
}`, null, (preview) => /reading 'name'|property "name"/.test(preview.text) && /expects props/.test(preview.text) && /line 4/.test(preview.text)],

  ['usage example under the component', 'jsx', code`
const Badge = ({ color = 'gray', children }) => (
  <span style={{ background: color }}>{children}</span>
);

// Usage
<Badge color="gold">New</Badge>`, null, shows(/^New$/)],

  ['generic table in a block labelled typescript', 'typescript', code`
import React from 'react';

interface Column<T> {
  key: keyof T;
  title: string;
}

function Table<T extends { id: number }>({ rows, columns }: { rows: T[]; columns: Column<T>[] }) {
  return (
    <table>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>{columns.map((c) => <td key={String(c.key)}>{String(row[c.key])}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Demo() {
  const rows = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Lin' }];
  return <Table rows={rows} columns={[{ key: 'name', title: 'Name' }]} />;
}`, null, shows(/Ada[\s\S]*Lin/)],

  ['canvas game loop', 'jsx', code`
import React, { useRef, useEffect, useCallback } from 'react';

const W = 200, H = 100;

export default function Ball() {
  const ref = useRef(null);
  const pos = useRef({ x: 10, y: 10, dx: 3, dy: 2 });

  const step = useCallback((ctx) => {
    const p = pos.current;
    p.x += p.dx; p.y += p.dy;
    if (p.x < 5 || p.x > W - 5) p.dx *= -1;
    if (p.y < 5 || p.y > H - 5) p.dy *= -1;
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
    document.title = \`\${p.x > 10 ? 'moving' : 'still'}\`;
  }, []);

  useEffect(() => {
    let raf;
    const ctx = ref.current.getContext('2d');
    const loop = () => { step(ctx); raf = requestAnimationFrame(loop); };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [step]);

  return <><h3>Bouncing ball</h3><canvas ref={ref} width={W} height={H} /></>;
}`, null, shows(/Bouncing ball/)],

  ['regexes, comparisons and template text that can confuse TypeScript parsing', 'jsx', code`
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const cmp = (a, b, c) => a < b && b > c ? (a) : (c);
const pick = (x) => x ? (x) : (y) => y;
const html = \`<div class="x">\${1 < 2 ? 'a<b' : '>'}</div>\`;
export default function App() {
  return (
    <p>
      {String(isEmail('a@b.co'))} {cmp(1, 3, 2)} {typeof pick(0)} {html}
    </p>
  );
}`, null, (preview) => preview.root === 'true 1 function <div class="x">a<b</div>'],

  ['waits for the page before mounting', 'jsx', code`
import { createRoot } from 'react-dom/client';
const App = () => <p>late mount</p>;
document.addEventListener('DOMContentLoaded', () => {
  createRoot(document.getElementById('root')).render(<App />);
});`, null, shows(/^late mount$/)],

  ['top-level await', 'jsx', code`
const data = await Promise.resolve([1, 2, 3]);
export default function App() {
  return <p>{data.length}</p>;
}`, null, (preview) => preview.root === '3' || /syntax error/.test(preview.text)],

  ['decorators or other syntax Babel refuses', 'jsx', code`
@observer
class Store {}
export default function App() { return <p>x</p>; }`, null, (preview) => /syntax error/.test(preview.text)],

];

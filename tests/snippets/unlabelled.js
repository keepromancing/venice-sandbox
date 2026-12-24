// Code blocks without a language label, as Venice shows them after a reload.
// [name, what it should be taken for, whether it runs on its own, code]
const { code } = require('./code');

module.exports = [
  // Pieces of a React game, quoted next to it
  ['useEffect with a timer', 'react', false, code`
useEffect(() => {
  if (mode !== 'cpu' || turn !== CPU || outcome) return;
  const id = window.setTimeout(() => play(bestMove(board)), 350);
  return () => window.clearTimeout(id);
}, [mode, turn, outcome, board]);`],

  ['useEffect, short', 'react', false, code`
useEffect(() => {
  if (!outcome) return;
  setScores(s => ({ ...s, [outcome.mark]: s[outcome.mark] + 1 }));
}, [outcome]);`],

  ['useEffect with localStorage', 'react', false, code`
useEffect(() => {
  const saved = localStorage.getItem('scores');
  if (saved) setScores(JSON.parse(saved));
}, []);

useEffect(() => {
  localStorage.setItem('scores', JSON.stringify(scores));
}, [scores]);`],

  ['setter with a body', 'script', false, code`
setScores(s => {
  const key = outcome.mark;
  return { ...s, [key]: s[key] + 1 };
});`],

  ['setter, one line', 'script', false, code`
setScores(s => (key === 'X' ? { ...s, X: s.X + 1 } : { ...s, O: s.O + 1 }));`],

  ['board.map in braces', 'react', false, code`
{board.map((mark, i) => {
  const won = outcome?.line.includes(i);
  return (
    <button key={i} className={won ? 'cell won' : 'cell'} onClick={() => play(i)}>
      {mark}
    </button>
  );
})}`],

  ['win lines and a helper', 'script', false, code`
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function winner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}`],

  ['state with a type', 'react', false, code`
const [history, setHistory] = useState<Board[]>([EMPTY_BOARD]);
const [step, setStep] = useState(0);`],

  ['types only', 'script', false, code`
type Player = 'X' | 'O';
type Cell = Player | null;
type Board = Cell[];

interface Props {
  size: number;
  onWin?: (p: Player) => void;
}`],

  ['handler with types', 'script', false, code`
const handleCellClick = (index: number): void => {
  if (board[index] || result.status !== 'playing') return;
  const next = board.slice();
  next[index] = player;
  setBoard(next);
};`],

  ['nullish line', 'script', false, code`
const v = board[a] ?? null;
if (v && v === board[b]) return v;`],

  ['return with markup', 'react', false, code`
return (
  <div className="board">
    {cells.map((c, i) => <Cell key={i} value={c} />)}
  </div>
);`],

  ['ternary with markup', 'react', false, code`
{status === 'won' ? <p className="win">{winner} wins</p> : <p>Next: {player}</p>}`],

  ['a small component', 'react', true, code`
function Square({ value, onClick }) {
  return <button className="square" onClick={onClick}>{value}</button>;
}`],

  ['typed component, no import', 'react', true, code`
export function Badge({ label }: { label: string }) {
  return <span className="badge">{label}</span>;
}`],

  ['arrow component returning markup', 'react', true, code`
const Card = ({ title, children }) => (
  <section className="card">
    <h2>{title}</h2>
    {children}
  </section>
);`],

  ['app with hooks, no import', 'react', true, code`
function App() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>Clicked {n} times</button>;
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);`],

  ['app with an apostrophe in its text', 'react', true, code`
import { useState } from 'react';

export default function App() {
  const [ok, setOk] = useState(false);
  return (
    <main>
      <p>Don't worry, it's fine // really</p>
      <button onClick={() => setOk(!ok)}>{ok ? 'Yes' : 'No'}</button>
    </main>
  );
}`],

  ['typed app', 'react', true, code`
import { useState } from 'react';

interface Todo { id: number; text: string; done: boolean }

export default function Todos(): JSX.Element {
  const [items, setItems] = useState<Todo[]>([]);
  return <ul>{items.map((t) => <li key={t.id}>{t.text}</li>)}</ul>;
}`],

  ['markup with a component', 'react', true, code`
<Card title="Hello">
  <p>Content</p>
</Card>`],

  ['provider with braces', 'react', false, code`
root.render(
  <StrictMode>
    <App />
  </StrictMode>,
);`],

  // Plain JavaScript that works alone
  ['page built by a script', 'script', true, code`
(() => {
  'use strict';
  const root = document.getElementById('app');
  root.innerHTML = \`
    <h2>Tic-Tac-Toe</h2>
    <div class="board"></div>
    <p>(<b>X</b> starts)</p>\`;
  const board = root.querySelector('.board');
  for (let i = 0; i < 9; i++) {
    const cell = document.createElement('button');
    cell.className = 'cell';
    cell.addEventListener('click', () => { cell.textContent = 'X'; });
    board.appendChild(cell);
  }
})();`],

  ['page with nested template strings', 'script', true, code`
const items = ['a', 'b'];
document.body.innerHTML = \`<ul>\${items.map((x) => \`<li>\${x.toUpperCase()} (<i>new</i>)</li>\`).join('')}</ul>\`;`],

  ['canvas animation', 'script', true, code`
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const ctx = canvas.getContext('2d');
let x = 0;
function frame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillRect(x++ % 300, 50, 20, 20);
  requestAnimationFrame(frame);
}
frame();`],

  ['prints a table', 'script', true, code`
const people = [{ name: 'Ada', age: 36 }, { name: 'Alan', age: 41 }];
console.table(people);
for (const p of people) console.log(\`\${p.name} is \${p.age}\`);`],

  ['guessing game with pop-ups', 'script', true, code`
const secret = Math.floor(Math.random() * 10) + 1;
let guess;
while (guess !== secret) {
  guess = Number(prompt('Pick a number from 1 to 10'));
}
alert('Got it!');`],

  ['terminal program', 'script', true, code`
const readline = require('readline');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('Name? ', (name) => {
  console.log(\`Hi \${name}\`);
  rl.close();
});`],

  // Plain JavaScript that needs something else
  ['script.js of a three-file answer', 'script', false, code`
const cells = document.querySelectorAll('.cell');
const statusText = document.getElementById('status');
const resetBtn = document.querySelector('#reset');
let player = 'X';

cells.forEach((cell) => cell.addEventListener('click', () => {
  cell.textContent = player;
  player = player === 'X' ? 'O' : 'X';
  statusText.textContent = \`\${player}'s turn\`;
  console.log('moved');
}));
resetBtn.addEventListener('click', () => cells.forEach((c) => { c.textContent = ''; }));`],

  ['one listener', 'script', false, code`
document.getElementById('toggle').addEventListener('click', () => {
  document.body.classList.toggle('dark');
});`],

  ['key handler', 'script', false, code`
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') moveLeft();
  if (e.key === 'ArrowRight') moveRight();
});`],

  ['fetch helper', 'script', false, code`
async function load(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}`],

  ['express server', 'script', false, code`
const express = require('express');
const app = express();
app.get('/', (req, res) => res.send('Hello'));
app.listen(3000, () => console.log('Listening'));`],

  ['class only', 'script', false, code`
class Vector {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
  add(o) {
    return new Vector(this.x + o.x, this.y + o.y);
  }
}`],

  // HTML and CSS
  ['whole page', 'html', true, code`
<!DOCTYPE html>
<html lang="en">
<head><title>Game</title></head>
<body><div id="app"></div><script>document.getElementById('app').textContent = 'hi';</script></body>
</html>`],

  ['whole page after a comment', 'html', true, code`
<!-- index.html -->
<!doctype html>
<html><body><h1>Hi</h1></body></html>`],

  ['html fragment', 'html', true, code`
<div class="card">
  <h1>Hello</h1>
  <button onclick="alert('hi')">Say hi</button>
</div>`],

  ['html for a three-file answer', 'html', true, code`
<div class="board">
  <button class="cell"></button>
  <button class="cell"></button>
</div>
<p id="status">X's turn</p>
<script src="script.js"></script>`],

  ['library links', 'html', false, code`
<script src="https://cdn.tailwindcss.com"></script>
<link rel="stylesheet" href="style.css">`],

  ['fragment with a module script', 'html', true, code`
<canvas id="c"></canvas>
<script type="module">
  import * as THREE from 'https://unpkg.com/three/build/three.module.js';
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c') });
</script>`],

  ['svg with an xml line', 'html', true, code`
<?xml version="1.0" encoding="UTF-8"?>
<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`],

  ['styles', 'css', true, code`
.board {
  display: grid;
  grid-template-columns: repeat(3, 100px);
  gap: 8px;
}
.cell:hover { background: #eee; }`],

  ['styles starting with an element', 'css', true, code`
button {
  padding: 8px 12px;
  border-radius: 6px;
}

button:disabled { opacity: .5; }`],

  ['styles starting with a comment and variables', 'css', true, code`
/* Theme */
:root {
  --accent: #6b4ce6;
  --bg: #0d0f15;
}
body { background: var(--bg); }`],

  ['media query', 'css', true, code`
@media (max-width: 600px) {
  .board { grid-template-columns: 1fr; }
}`],

  ['keyframes', 'css', true, code`
@keyframes pop {
  from { transform: scale(0); }
  to { transform: scale(1); }
}`],

  ['attribute selector', 'css', true, code`
input[type="range"], .slider > input {
  accent-color: rebeccapurple;
}`],

  // Not for the preview
  ['shell commands', 'none', false, code`
npm create vite@latest my-app -- --template react-ts
cd my-app
npm install
npm run dev`],

  ['shell with a prompt sign', 'none', false, code`
$ node server.js
Listening on port 3000`],

  ['folder tree', 'none', false, code`
src/
├── App.tsx
├── components/
│   └── Board.tsx
└── main.tsx`],

  ['plain sentence', 'none', false, code`
Open the document in a new window, then press save. This is only a function of time.`],

  ['numbered steps', 'none', false, code`
1. Import the file
2. Let it run for a minute
3. Export the class list`],

  ['json', 'none', false, code`
{
  "name": "ttt",
  "scripts": { "dev": "vite", "build": "tsc && vite build" }
}`],

  ['json array', 'none', false, code`
[
  { "id": 1, "const": "x" },
  { "id": 2, "const": "y" }
]`],

  ['python', 'none', false, code`
def winner(board):
    for a, b, c in WIN_LINES:
        if board[a] and board[a] == board[b] == board[c]:
            return board[a]
    return None

print(winner(['X'] * 9))`],

  ['python class', 'none', false, code`
import random
from dataclasses import dataclass

@dataclass
class Player:
    name: str
    score: int = 0`],

  ['rust', 'none', false, code`
fn main() {
    let board = [None; 9];
    let mut player = 'X';
    println!("{:?}", board);
}`],

  ['go', 'none', false, code`
package main

import "fmt"

func main() {
	var board [9]rune
	for i := range board {
		fmt.Println(i)
	}
}`],

  ['java', 'none', false, code`
public class Main {
    public static void main(String[] args) {
        var list = new ArrayList<String>();
        System.out.println(list.size());
    }
}`],

  ['c#', 'none', false, code`
using System;

var board = new char[9];
Console.WriteLine(string.Join(",", board));`],

  ['c', 'none', false, code`
#include <stdio.h>

int main(void) {
    printf("hi\n");
    return 0;
}`],

  ['swift', 'none', false, code`
import SwiftUI

struct ContentView: View {
    @State private var count = 0
    var body: some View {
        Button("Tap \(count)") { count += 1 }
    }
}`],

  ['kotlin', 'none', false, code`
fun main() {
    val board = Array(9) { ' ' }
    println(board.size)
}`],

  ['php', 'none', false, code`
<?php
function greet($name) {
    return "Hi " . $name;
}
echo greet('Ada');`],

  ['ruby', 'none', false, code`
def greet(name)
  puts "Hi #{name}"
end

greet('Ada')`],

  ['sql', 'none', false, code`
SELECT name, COUNT(*) AS wins
FROM games
WHERE winner IS NOT NULL
GROUP BY name;`],

  ['yaml', 'none', false, code`
services:
  web:
    image: nginx
    ports:
      - "80:80"`],

  ['env file', 'none', false, code`
VITE_API_URL=https://example.com
VITE_DEBUG=true`],

  ['error output', 'none', false, code`
TypeError: Cannot read properties of null (reading 'addEventListener')
    at script.js:12:9`],

  ['vue component', 'none', false, code`
<template>
  <button @click="n++">{{ n }}</button>
</template>

<script setup>
import { ref } from 'vue';
const n = ref(0);
</script>`],

];

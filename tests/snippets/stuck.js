// Code that never stops, and code that only looks like it.
const { code } = require('./code');

// [name, label, code, what the error should say about the place, options]
exports.stuck = [
  ['plain script, while (true)', 'js', code`
console.log('before');
let n = 0;
while (true) {
  n++;
}
console.log('after');`, 'line 3'],

  ['random free cell on a full board', 'js', code`
const board = Array(9).fill('X');
document.body.innerHTML = '<p>Your move</p>';
function cpuMove() {
  let i;
  do {
    i = Math.floor(Math.random() * 9);
  } while (board[i]);
  board[i] = 'O';
}
cpuMove();`, 'at cpuMove, line'],

  ['whole HTML page, for (;;)', 'html', code`
<!DOCTYPE html>
<html>
<head><title>x</title></head>
<body>
<h1>Game</h1>
<script>
  function start() {
    for (;;) { Math.sqrt(2); }
  }
  start();
</script>
</body>
</html>`, 'at start, line 8'],

  ['HTML fragment, button', 'html', code`
<button id="go">Go</button>
<script>
  document.getElementById('go').onclick = () => {
    let x = 10;
    while (x > 0) x++;
  };
</script>`, 'line 5', { click: '#go' }],

  ['React, while drawing', 'tsx', code`
import { useState } from 'react';
export default function App() {
  const [n] = useState<number>(1);
  let i = n;
  while (i !== 0) { i += 2; }
  return <p>{i}</p>;
}`, 'line 5'],

  ['React, in a click', 'jsx', code`
export default function App() {
  const go = () => {
    for (let i = 0; i < 10; i--) { Math.abs(i); }
  };
  return <button onClick={go}>Go</button>;
}`, 'line 3', { click: 'button' }],

  ['terminal program', 'js', code`
const readline = require('readline');
console.log('starting');
let i = 1;
while (i) {
  i = i === 1 ? 2 : 1;
}`, 'line 4'],

  ['endless await without a pause', 'js', code`
async function spin() {
  while (true) {
    await null;
  }
}
spin();
console.log('started');`, 'spin'],

  ['loop that swallows errors', 'js', code`
function inner() {
  while (true) { Math.random(); }
}
for (let i = 0; i >= 0; i++) {
  try { inner(); } catch (e) { /* ignore */ }
}`, 'line'],

  ['recursion that takes forever', 'js', code`
function fib(n) {
  if (n < 2) return n;
  return fib(n - 1) + fib(n - 2);
}
console.log(fib(70));`, 'at fib, line'],

  ['endless generator', 'js', code`
function* numbers() {
  let n = 0;
  while (true) { yield n++; }
}
let sum = 0;
for (const n of numbers()) { sum += n; }
console.log(sum);`, 'line'],

  ['slow steps that move the page', 'js', code`
document.body.innerHTML = '<div id="list"></div>';
const list = document.getElementById('list');
while (list.children.length >= 0) {
  list.append(document.createElement('p'));
  list.offsetHeight;
}`, 'line 3'],
];

// [name, label, code, what it prints when it's done, options]
exports.busy = [
  ['pop-up game, slow answers', 'js', code`
let tries = 0;
let guess;
while (guess !== '7') {
  tries++;
  guess = prompt('Number?');
}
console.log('done after ' + tries);`, 'done after 3', { answers: ['1', '2', '7'], think: 3500 }],

  ['async loop with pauses, 8 s', 'js', code`
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
let n = 0;
while (Date.now() - t0 < 8000) {
  for (let i = 0; i < 1e5; i++) n++;
  await pause(20);
}
console.log('done, still smooth');`, 'done, still smooth'],

  ['animation with heavy frames, 9 s', 'js', code`
document.body.innerHTML = '<p id="out">working</p>';
const out = document.getElementById('out');
const t0 = performance.now();
function frame() {
  const end = performance.now() + 40;
  while (performance.now() < end) { Math.sqrt(end); }
  if (performance.now() - t0 < 9000) requestAnimationFrame(frame);
  else { out.textContent = 'animation finished'; console.log('animation finished'); }
}
frame();`, 'animation finished'],

  ['timer that is always late, 8 s', 'js', code`
let n = 0;
const t0 = Date.now();
const id = setInterval(() => {
  const end = Date.now() + 120;
  while (Date.now() < end) { n++; }
  if (Date.now() - t0 > 8000) { clearInterval(id); console.log('timer finished'); }
}, 10);`, 'timer finished'],

  ['long but finite, 3 s', 'js', code`
const end = Date.now() + 3000;
let n = 0;
while (Date.now() < end) { n++; }
console.log('finished counting');`, 'finished counting'],

  ['page that waits 7 s for a library', 'html', code`
<!DOCTYPE html>
<html><body><p id="p">loading</p>
<script>
  let n = 0;
  for (let i = 0; i < 1e6; i++) n++;
  requestAnimationFrame(function tick() { for (let i = 0; i < 1e6; i++) n++; requestAnimationFrame(tick); });
</script>
<script src="https://unpkg.com/a-slow-library"></script>
<script>
  for (let i = 0; i < 1e6; i++) n++;
  console.log('page finished');
</script></body></html>`, 'page finished'],
];

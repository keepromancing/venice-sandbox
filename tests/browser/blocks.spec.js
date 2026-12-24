const { test, expect } = require('../support/venice');
const { code } = require('../snippets/code');

test.describe('other kinds of code', () => {
  const REACT = '<script crossorigin src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"></script><script crossorigin src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"></script>';

  for (const [name, label, text, looksRight] of [
    ['HTML fragment', 'html', '<div class="card"><h1>Hello</h1><p>World</p></div>', (seen) => /Hello\s+World/.test(seen.text) && !seen.log.length],
    ['HTML page with its own script', 'html', code`
<!DOCTYPE html>
<html><head><title>T</title></head><body><ul id="list"></ul>
<script>const item = document.createElement('li'); item.textContent = 'made'; document.getElementById('list').append(item); console.log('ran');</script>
</body></html>`, (seen) => /made/.test(seen.text) && seen.log.join() === 'ran'],
    ['HTML page that loads React itself', 'html', `<!DOCTYPE html><html><head>${REACT}</head><body><div id="root"></div><script>ReactDOM.createRoot(document.getElementById("root")).render(React.createElement("p", null, "own react"))</script></body></html>`, (seen) => seen.root === 'own react'],
    ['HTML page that brings its own Babel', 'html', `<!DOCTYPE html><html><head>${REACT}<script src="https://unpkg.com/@babel/standalone@7.29.9/babel.min.js"></script></head><body><div id="root"></div>
<script type="text/babel">
function App() { const list = []; for (let i = 0; i < 3; i++) { list.push(<li key={i}>Don't {i}</li>); } return <ul>{list}</ul>; }
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
</script></body></html>`, (seen) => /Don't 2/.test(seen.root)],
    ['HTML page with an import map, a shader and JSON', 'html', code`
<!DOCTYPE html>
<html><body><p id="out"></p>
<script type="importmap">{ "imports": { "five": "data:text/javascript,export default 5" } }</script>
<script type="x-shader/x-vertex" id="shader">void main() { for (int i = 0; i < 3; i++) { gl_Position = vec4(1.0); } }</script>
<script type="application/json" id="data">{ "while (true)": "{ x }" }</script>
<script type="module">
import five from 'five';
let sum = 0;
for (const n of [1, 2, 3]) sum += n;
const text = (id) => document.getElementById(id).textContent;
document.getElementById('out').textContent = [five, sum, text('shader').includes('vcs'), Object.keys(JSON.parse(text('data')))[0]].join(' / ');
</script></body></html>`, (seen) => seen.text.trim() === '5 / 6 / false / while (true)'],
    ['Tailwind, without its notice in the log', 'html', '<div class="p-4 flex text-red-500"><b>tw</b></div>', (seen) => /tw/.test(seen.text) && !seen.log.length],
    ['SVG', 'svg', '<svg viewBox="0 0 10 10"><text x="1" y="5">svg</text></svg>', (seen) => /svg/.test(seen.text)],
    ['CSS on an example page', 'css', '.card { color: red; }\nbody { margin: 0; }', (seen) => /Heading 1/.test(seen.text)],
    ['JavaScript that draws', 'js', "document.getElementById('app').textContent = 'dom ok';", (seen) => /dom ok/.test(seen.text) && !seen.log.length],
    ['browser storage', 'js', "localStorage.setItem('a', '1');\ndocument.getElementById('app').textContent = 'stored ' + localStorage.getItem('a');", (seen) => /stored 1/.test(seen.text)],
    ['top-level await', 'js', "const x = await Promise.resolve(5);\nconsole.log('got', x);", (seen) => /got 5/.test(seen.text)],
    ['unusual syntax', 'js', code`
function strict() { 'use strict'; return this === undefined; }
function loose() { return this === undefined; }
console.log(strict(), loose());
outer: for (const a of [1, 2, 3]) { for (let b = 0; ; b++) { if (b > a) continue outer; if (a === 3) break outer; } }
const o = { while: 1, for(x) { return x; }, get size() { return 7; } };
class A extends (class { constructor() { this.a = 1; } }) { b = () => { return this.a; }; static make() { return new A(); } }
console.log(o.for(2), o.while, o.size, A.make().b());
let s = '';
for await (const x of (async function* () { yield 'x'; yield 'y'; })()) { s += x; }
do { s += '!'; } while (s.length < 5)
console.log(s, /[/]while\(/.source.length, 8 / 2 / 2);`, (seen) => seen.text.trim() === 'true false\n2 1 7 1\nxy!!! 10 2'],
    ['a server is refused with a reason', 'js', "const express = require('express');\nconst app = express();\napp.listen(3000);", (seen) => !seen.previewing && /express/.test(seen.notice)],
    ['plain TypeScript is shown as code', 'typescript', 'const add = (a: number, b: number): number => a + b;\nconsole.log(add(1, 2));', (seen) => !seen.previewing && /TypeScript/.test(seen.notice)],
    ['Python is shown as code', 'python', "def f():\n    print('hi')\nf()", (seen) => !seen.previewing && /python/.test(seen.notice)],
  ]) {
    test(name, async ({ venice }) => {
      await venice.open([{ label, code: text }]);
      await venice.until(looksRight);
    });
  }

  test('Tailwind is loaded only when its classes are used', async ({ venice }) => {
    const loaded = async () => (await venice.preview()).evaluate(() => document.documentElement.dataset.tailwind);
    await venice.open([{ label: 'html', code: '<div class="p-4 flex">a</div>' }]);
    await expect.poll(loaded).toBe('loaded');
    await venice.open([{ label: 'html', code: '<div class="card">b</div>' }]);
    await venice.until((seen) => /b/.test(seen.text));
    expect(await loaded()).toBeUndefined();
  });
});

test.describe('terminal programs', () => {
  for (const [name, text, inputs, looksRight] of [
    ['a question comes after earlier output', code`
const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
console.log('Welcome');
process.stdout.write('no newline ');
rl.question('Name? ', (n) => { console.log('Hi ' + n, { len: n.length }); rl.close(); });`, ['Ada'], /Welcome\nno newline Name\? Ada\nHi Ada \{ len: 3 \}\n+\[Closed/],
    ['the version with promises', code`
import readline from 'node:readline/promises';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const a = await rl.question('A? ');
const b = await rl.question('B? ');
console.log(Number(a) + Number(b));
rl.close();`, ['2', '3'], /A\? 2\nB\? 3\n5\n/],
    ['line events and prompt()', code`
const rl = require('readline').createInterface({ input: process.stdin });
rl.setPrompt('> '); rl.prompt();
rl.on('line', (l) => { if (l === 'exit') return process.exit(0); console.log('you said ' + l); rl.prompt(); });`, ['hello', 'exit'], /> hello\nyou said hello\n> exit\n+\[Process exited with code 0/],
    ['only process.stdin', "process.stdin.on('data', (d) => { console.log('got ' + d.trim()); });", ['x'], /got x/],
    ['a loop over lines', code`
const rl = require('readline').createInterface({ input: process.stdin });
for await (const line of rl) { if (line === 'q') break; console.log(line.toUpperCase()); }
console.log('bye');`, ['abc', 'q'], /ABC[^]*bye/],
    ['a crash shows its message and line', "const rl = require('readline').createInterface({ input: process.stdin });\nconst u = null;\nu.name;", [], /TypeError: .*\n {4}at line 3/],
  ]) {
    test(name, async ({ venice }) => {
      await venice.open([{ label: 'js', code: text }]);
      const preview = await venice.preview();
      for (const input of inputs) {
        await preview.fill('#__vcs_in', input);
        await preview.press('#__vcs_in', 'Enter');
        await venice.page.waitForTimeout(150);
      }
      await venice.until((seen) => looksRight.test(seen.text) && !seen.log.length);
    });
  }

  test('colours, tables and clearing', async ({ venice }) => {
    await venice.open([{ label: 'js', code: code`
const rl = require('readline').createInterface({ input: process.stdin });
console.log('gone'); console.clear();
console.log('\x1b[31mred\x1b[0m plain'); console.table([{ a: 1 }]);` }]);
    await venice.until((seen) => /red plain/.test(seen.text) && !/gone/.test(seen.text) && /a\n0 +1/.test(seen.text));
    await expect((await venice.preview()).getByText('red', { exact: true })).toHaveCSS('color', 'rgb(248, 113, 113)');
  });
});

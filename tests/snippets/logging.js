// What ends up in the log, and where. [name, label, code, where ('page' is the preview itself, 'log' the strip below it), check]
const { code } = require('./code');

const has = (...wanted) => (text) => wanted.every((one) => (one instanceof RegExp ? one.test(text) : text.includes(one)));

module.exports = [
  ['objects read like code, 1 and "1" differ', 'js', code`
console.log({ id: 1, zip: '1', ok: true, none: undefined, n: null });`, 'page', has("{ id: 1, zip: '1', ok: true, none: undefined, n: null }")],

  ['self-reference and shared objects', 'js', code`
const o = { n: 1 }; o.self = o;
const s = { a: 1 };
console.log(o);
console.log({ x: s, y: s });`, 'page', has('{ n: 1, self: [Circular] }', '{ x: { a: 1 }, y: { a: 1 } }')],

  ['Map, Set, Date, RegExp, NaN, -0, big numbers', 'js', code`
console.log(new Map([['a', 1]]), new Set([1, 'b']), new Date(0), /x/g, NaN, -0, 10n, Symbol('s'));`, 'page', has("Map(1) { 'a' => 1 } Set(2) { 1, 'b' } 1970-01-01T00:00:00.000Z /x/g NaN -0 10n Symbol(s)")],

  ['classes, functions, private-looking keys', 'js', code`
class User { constructor() { this.name = "Bo"; this['last-login'] = 3; } }
console.log(new User(), User, function go() {}, () => {});`, 'page', has("User { name: 'Bo', 'last-login': 3 } [class User] [Function go] [Function (anonymous)]")],

  ['%s %d %c placeholders', 'js', code`
console.log('%s is %d years', 'Ada', 36);
console.log('%cBig red', 'color: red; font-size: 40px');
console.log('100% sure', 5);`, 'page', (t) => has('Ada is 36 years', 'Big red', '100% sure 5')(t) && !/color: red/.test(t)],

  ['table, group, time, assert, count, dir', 'js', code`
console.table([{ a: 1, b: 'x' }, { a: 22, b: 'y' }]);
console.group('Team'); console.log('inside'); console.groupEnd(); console.log('outside');
console.time('t'); console.timeEnd('t');
console.assert(1 === 2, 'math'); console.assert(true, 'hidden');
console.count('c'); console.count('c'); console.dir({ d: 1 });`, 'page', (t) => has(/ {3}a {3}b\n0 {2}1 {3}'x'|a {3}b/, 'Team\n  inside\noutside', /t: [\d.]+ ms/, 'Assertion failed math', 'c: 1\nc: 2', '{ d: 1 }')(t) && !/hidden/.test(t)],

  ['error text plus the right line', 'js', code`
// demo
function load() {
  throw new TypeError('user is missing');
}
try { load(); } catch (e) { console.error(e); }`, 'page', has(/TypeError: user is missing\n {4}at load, line 3/)],

  ['uncaught error in plain JS', 'js', code`
console.log('start');
const x = 1;
missingThing();`, 'page', has('start', /ReferenceError: missingThing is not defined\n {4}at .*line 3/)],

  ['error in a timer', 'js', code`
console.log('a');
setTimeout(() => {
  throw new Error('later');
}, 50);`, 'page', has('a', /Uncaught Error: later\n {4}at .*line 3/)],

  ['unhandled promise', 'js', code`
console.log('a');
Promise.reject(new Error('nope'));`, 'page', has(/Unhandled rejection: Error: nope/)],

  ['syntax error says where', 'js', code`
console.log('a');
const y = ;
`, 'page', has(/SyntaxError: .*\n {4}at line 2/)],

  ["'<!--' then '<script>' no longer blanks the preview", 'js', code`
const blocked = ['<!--', '<script>', '</script>'];
console.log(blocked.length, blocked.join(' '));`, 'page', has('3 <!-- <script> </script>')],

  ['no output', 'js', code`
const add = (a, b) => a + b;
add(1, 2);`, 'page', has('Finished with no console output.')],

  ['late output replaces that note', 'js', code`
setTimeout(() => console.log('late'), 500);`, 'page', (t) => t.trim() === 'late'],

  ['console.clear', 'js', code`
console.log('old'); console.clear(); console.log('new');`, 'page', (t) => t.trim() === 'new'],

  ['500 lines all kept', 'js', code`
for (let i = 1; i <= 500; i++) console.log("row " + i);`, 'page', (t) => t.trim().split('\n').length === 500 && !/skipped/.test(t)],

  ['100,000 lines: newest 1,000 and a note', 'js', code`
for (let i = 1; i <= 100000; i++) console.log("row " + i);
console.log("the end");`, 'page', (t) => /99,001 earlier lines skipped/.test(t) && /row 100000\nthe end/.test(t)],

  ['heavily shared data, 10 MB array, huge string', 'js', code`
let b = {}; for (let i = 0; i < 25; i++) b = { x: b, y: b };
console.log(b);
console.log(new Uint8Array(1e7));
console.log('x'.repeat(1e6));
console.log('done');`, 'page', has('Uint8Array(10000000) [', '9999900 more', '(990000 more characters)', 'done')],

  ['awkward values never break the log', 'js', code`
const g = { get boom() { throw new Error('no'); }, ok: 1 };
const p = new Proxy({}, { ownKeys() { throw new Error('trap'); } });
console.log(g, p, Object.create(null), [, 1], new Error(''));
console.log('still here');`, 'page', has('{ boom: [Getter], ok: 1 }', '[Unreadable value]', 'still here')],

  ['page elements', 'js', code`
const d = document.createElement('div'); d.className = 'card'; d.append('hi');
document.body.append(d);
console.log(d, document.querySelectorAll('.card'));`, 'log', has('<div class="card"> NodeList(1) [ <div class="card"> ]')],

  ['crash in JS that draws', 'js', code`
document.getElementById('app').textContent = 'hi';

null.boom;`, 'log', has(/error: Uncaught TypeError: .*\n {4}at .*line 3/)],

  ['full HTML page: line number matches the source', 'html', code`
<!DOCTYPE html>
<html>
<head>
<title>T</title>
</head>
<body>
<p>hi</p>
<script>
function go() {
  oops();
}
go();
</script>
</body>
</html>`, 'log', has(/oops is not defined\n {4}at go, line 10/)],

  ['HTML fragment: line number matches the source', 'html', code`
<p>hi</p>
<script>
  oops();
</script>`, 'log', has(/oops is not defined\n {4}at .*line 3/)],

  ['React crash names the component and line', 'jsx', code`
export default function Card({ user }) {
  return (
    <p>{user.name}</p>
  );
}`, 'log', has(/TypeError: .*\n {4}at Card, line 3/)],

  ['a real error survives endless frame logs', 'js', code`
document.body.append('game');
let f = 0;
const t = setInterval(() => { for (let i = 0; i < 300; i++) console.log('frame', f++); if (f >= 3000) { clearInterval(t); console.error(new Error('REAL PROBLEM')); } }, 50);`, 'log', has('REAL PROBLEM')],

  ['5,000 thrown errors stay bounded', 'js', code`
document.body.append('x');
for (let i = 0; i < 5000; i++) setTimeout(() => { throw new Error('tick ' + i); }, 0);`, 'log', (t) => /tick 4999/.test(t) && t.split('\n').length < 1600],

];

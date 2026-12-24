// Short React snippets. [name, label, code, check, options]
const { code } = require('./code');

const draws = (text) => (preview) => preview.root === text;
const says = (pattern) => (preview) => pattern.test(preview.text);

module.exports = [
  // Things that should keep working
  ['named import', 'jsx', code`
import { useState } from 'react';
export default function App() { const [n] = useState(5); return <p>count {n}</p>; }`, draws('count 5')],

  ['no import line at all', 'jsx', code`
function App() { const [n] = useState(8); return <p>{n}</p>; }`, draws('8')],

  ['const { useState } = React', 'jsx', code`
const { useState } = React;
function App() { const [n] = useState(9); return <p>{n}</p>; }`, draws('9')],

  ['React.useState, no import', 'jsx', code`
export default function App() { const [n] = React.useState(3); return <p>{n}</p>; }`, draws('3')],

  ['mounts itself with ReactDOM.createRoot', 'jsx', code`
function App() { return <p>self</p>; }
ReactDOM.createRoot(document.getElementById('root')).render(<App />);`, draws('self')],

  ['default import plus named', 'jsx', code`
import React, { useState } from 'react';
export default function App() { const [n] = useState(1); return <p>{n}</p>; }`, draws('1')],

  ['arrow component, default export by name', 'jsx', code`
import React from 'react';
const App = () => <p>arrow</p>;
export default App;`, draws('arrow')],

  ['anonymous default export', 'jsx', code`
export default () => <div>Hi</div>`, draws('Hi')],

  ['multi-line import', 'jsx', code`
import React, {
  useState,
  useEffect,
} from 'react';
export default function App() { const [n, s] = useState(0); useEffect(() => { s(4); }, []); return <p>{n}</p>; }`, draws('4')],

  ['class component', 'jsx', code`
import React from 'react';
export default class Hello extends React.Component { render() { return <p>class</p>; } }`, draws('class')],

  ['memo and forwardRef', 'jsx', code`
import { memo, forwardRef } from 'react';
const In = forwardRef((p, r) => <i ref={r}>x</i>);
const App = memo(() => <p>m<In /></p>);
export default App;`, draws('mx')],

  ['context', 'jsx', code`
const C = createContext('d');
function Kid() { return <b>{useContext(C)}</b>; }
export default function App() { return <C.Provider value="ctx"><Kid /></C.Provider>; }`, draws('ctx')],

  ['CSS import is ignored, page still shows', 'jsx', code`
import { useState } from 'react';
import './App.css';
export default function App() { return <p>styled</p>; }`, draws('styled')],

  ['unused third-party import is ignored', 'jsx', code`
import axios from 'axios';
export default function App() { return <p>unused ok</p>; }`, draws('unused ok')],

  ['third-party import only used on click', 'jsx', code`
import axios from 'axios';
export default function App() { return <button onClick={() => axios.get('/x')}>load</button>; }`, draws('load')],

  ["'use client' line", 'jsx', code`
'use client';
import { useState } from 'react';
export default function Page() { return <p>next</p>; }`, draws('next')],

  ['helper component first', 'jsx', code`
function Badge({ t }) { return <i>{t}</i>; }
export default function App() { return <p>has <Badge t="badge" /></p>; }`, draws('has badge')],

  ['emoji and </script> in text', 'jsx', code`
export default function App() { const s = '</script> 🎉'; return <p>{s}</p>; }`, draws('</script> 🎉')],

  ['React code in a block labelled js', 'js', code`
import React from 'react';
export default function App() { return <p>js label</p>; }`, draws('js label')],

  ['React code with no label', '', code`
import React, { useState } from 'react';
export default function App() { const [n] = useState(2); return <p>{n}</p>; }`, draws('2')],

  ['ReactDOM.render (older style)', 'jsx', code`
function App() { return <p>legacy</p>; }
ReactDOM.render(<App />, document.getElementById('root'));`, draws('legacy')],

  ['async/await in an effect', 'jsx', code`
export default function App() { const [t, s] = useState('...'); useEffect(() => { (async () => { await null; s('done'); })(); }, []); return <p>{t}</p>; }`, draws('done')],

  // Imports
  ['useId', 'jsx', code`
import { useId } from 'react'
export default function App() { return <p>{typeof useId()}</p>; }`, draws('string')],

  ['renamed import', 'jsx', code`
import { useState as us } from 'react'
export default function App() { const [n] = us(7); return <p>{n}</p>; }`, draws('7')],

  ['default import under another name', 'jsx', code`
import R from 'react';
export default function App() { const [n] = R.useState(3); return <p>{n}</p>; }`, draws('3')],

  ['import * as R', 'jsx', code`
import * as R from 'react';
export default function App() { const [n] = R.useState(6); return <p>{n}</p>; }`, draws('6')],

  ['createRoot from react-dom/client', 'jsx', code`
import { createRoot } from 'react-dom/client';
function App() { return <p>self</p>; }
createRoot(document.getElementById('root')).render(<App />);`, draws('self')],

  ['createPortal', 'jsx', code`
import { createPortal } from 'react-dom';
export default function App() { return <p>a{createPortal(<i>portal</i>, document.body)}</p>; }`, (preview) => /portal/.test(preview.text) && preview.root === 'a'],

  ['useTransition, useDeferredValue, Suspense, lazy', 'jsx', code`
import { useTransition, useDeferredValue, Suspense, lazy } from 'react';
const L = lazy(async () => ({ default: () => <b>lazy</b> }));
export default function App() { const [p] = useTransition(); const v = useDeferredValue('v'); return <Suspense fallback="wait"><p>{String(p)} {v} <L /></p></Suspense>; }`, draws('false v lazy')],

  ['comment after an import', 'jsx', code`
import { useReducer } from 'react'; // state
export default function App() { const [n] = useReducer((x) => x, 4); return <p>{n}</p>; }`, draws('4')],

  ['comments inside the braces', 'jsx', code`
import {
  useState, // local state
  useId // ids
} from 'react';
export default function App() { const [n] = useState(5); useId(); return <p>{n}</p>; }`, draws('5')],

  ['two imports on one line', 'jsx', code`
import React from 'react'; import { useState } from 'react';
export default function App() { const [n] = useState(6); return <p>{n}</p>; }`, draws('6')],

  ['"import" lines shown as text are left alone', 'jsx', code`
const sample = \`
import { useState } from 'react';
console.log(1);\`;
export default function App() { return <pre>{sample.trim()}</pre>; }`, draws("import { useState } from 'react';\nconsole.log(1);")],

  ['export { App as default }', 'jsx', code`
const Helper = () => <i>no</i>;
function App2() { return <p>picked</p>; }
export { App2 as default, Helper };`, draws('picked')],

  ['<script> element inside JSX', 'jsx', code`
export default function App() { return <div>hi<script src="x.js"></script></div>; }`, draws('hi')],

  ["'<!--' then '<script>' in strings", 'jsx', code`
const bad = ['<!--', '<script>'];
export default function App() { return <p>{bad.length} patterns</p>; }`, draws('2 patterns')],

  // TypeScript
  ['tsx label, typed props', 'tsx', code`
type P = { name: string };
const Hi = ({ name }: P) => <p>{name}</p>;
export default function App() { const n: string = 'ts'; return <Hi name={n} />; }`, draws('ts')],

  ['interface, React.FC, generic useState', 'tsx', code`
import React, { useState } from 'react';
interface Item { id: number; name: string }
const List: React.FC<{ items: Item[] }> = ({ items }) => <p>{items.map((i) => i.name).join('+')}</p>;
export default function App() { const [items] = useState<Item[]>([{ id: 1, name: 'a' }, { id: 2, name: 'b' }]); return <List items={items} />; }`, draws('a+b')],

  ['inline type import', 'tsx', code`
import { type FC, useState } from 'react'
const Hi: FC = () => { const [n] = useState(2); return <p>{n}</p>; };
export default Hi;`, draws('2')],

  ['multi-line import type', 'tsx', code`
import type {
  FC,
  ReactNode,
} from 'react';
const A: FC = () => <p>typed</p>;
export default A;`, draws('typed')],

  ['enum, as const, satisfies, non-null', 'tsx', code`
enum Color { Red = 'red' }
const cfg = { c: Color.Red } as const;
const z = { a: 1 } satisfies Record<string, number>;
export default function App() { const r = useRef<HTMLDivElement>(null!); return <p ref={r as any}>{cfg.c}{z.a}</p>; }`, draws('red1')],

  ['exported types', 'tsx', code`
export type Size = 's' | 'm';
export interface Props { size: Size }
export const Box = ({ size }: Props) => <p>{size}</p>;
export default () => <Box size="m" />;`, draws('m')],

  ['generic arrow function', 'tsx', code`
const first = <T,>(xs: T[]): T => xs[0];
export default function App() { return <p>{first<string>(['one', 'two'])}</p>; }`, draws('one')],

  ['TypeScript in a block labelled jsx', 'jsx', code`
function Hi({ name }: { name: string }) { return <p>{name}</p>; }
export default function App() { return <Hi name="mislabelled" />; }`, draws('mislabelled')],

  ['TypeScript React with no label', '', code`
import { useState } from 'react';
interface P { start: number }
export default function Counter({ start = 4 }: P) { const [n] = useState<number>(start); return <p>{n}</p>; }`, draws('4')],

  // A readable message instead of a blank page
  ['syntax mistake', 'jsx', code`
export default function App() {
  return <p>oops</div>;
}`, says(/closing|Unexpected|Expected/i)],

  ['throws while drawing', 'jsx', code`
export default function App() { const u = null; return <p>{u.name}</p>; }`, says(/reading 'name'|property "name"/)],

  ['throws before drawing', 'jsx', code`
const cfg = JSON.parse('{bad');
export default function App() { return <p>x</p>; }`, says(/JSON/)],

  ['mounts itself, then throws', 'jsx', code`
function App() { const u = null; return <p>{u.name}</p>; }
ReactDOM.createRoot(document.getElementById('root')).render(<App />);`, says(/reading 'name'|property "name"/)],

  ['throws inside an effect', 'jsx', code`
export default function App() { useEffect(() => { undefinedFunction(); }, []); return <p>x</p>; }`, says(/undefinedFunction is not defined/)],

  ['object used as text', 'jsx', code`
export default function App() { return <p>{{ a: 1 }}</p>; }`, says(/Objects are not valid as a React child/)],

  ['third-party package it needs', 'jsx', code`
import { Camera } from 'lucide-react';
export default function App() { return <Camera size={24} />; }`, says(/lucide-react/)],

  ['third-party package used through a property', 'jsx', code`
import { motion } from 'framer-motion';
export default function App() { return <motion.div>x</motion.div>; }`, says(/framer-motion/)],

  ['a context that provides its value itself, as in React 19', 'jsx', code`
import { createContext, use, useContext, useState } from 'react';
const Theme = createContext('light');
function Name() { return <b>{useContext(Theme)} {use(Theme)}</b>; }
export default function App() {
  const [theme] = useState('dark');
  return <Theme value={theme}><Name /><Theme.Consumer>{(value) => <i> {value}</i>}</Theme.Consumer></Theme>;
}`, draws('dark dark dark')],

  ['ref as an ordinary prop, as in React 19', 'jsx', code`
import { useEffect, useRef, useState } from 'react';
function Field({ ref, label }) { return <input ref={ref} aria-label={label} defaultValue="found" />; }
class Old extends React.Component { name = 'class'; render() { return null; } }
export default function App() {
  const field = useRef(null);
  const old = useRef(null);
  const [text, setText] = useState('');
  useEffect(() => { setText(field.current.value + ' ' + old.current.name); }, []);
  return <p><Field ref={field} label="x" /><Old ref={old} />{text}</p>;
}`, draws('found class')],

  ['use() waits for a promise', 'jsx', code`
import { Suspense, use } from 'react';
const answer = new Promise((resolve) => setTimeout(() => resolve('done'), 100));
function Answer() { return <p>{use(answer)}</p>; }
export default function App() { return <Suspense fallback={<p>waiting</p>}><Answer /></Suspense>; }`, draws('done')],

  ['draws in an element with another name', 'jsx', code`
import { createRoot } from 'react-dom/client';
function App() { return <p>other box</p>; }
createRoot(document.getElementById('app')).render(<App />);`, says(/^\s*other box\s*$/)],

  ['no element to draw in', 'jsx', code`
function App() { return <p>x</p>; }
ReactDOM.createRoot(document.querySelector('.nope')).render(<App />);`, says(/container is not a DOM element/i)],

  ['nothing to show', 'jsx', code`
const add = (a, b) => a + b;
add(1, 2);`, says(/component/i)],

  ['click handler error leaves the page up', 'jsx', code`
export default function App() { return <button onClick={() => { nope(); }}>press</button>; }`, (preview) => preview.root === 'press' && preview.log.some((x) => /nope is not defined/.test(x)), { click: 'button' }],

  // Which component gets shown when nothing is exported
  ['a constant comes first', 'jsx', code`
const API_URL = 'https://example.com';
function Dashboard() { return <p>dash</p>; }`, draws('dash')],

  ['small pieces first, page last', 'jsx', code`
const Button = ({ children }) => <b>{children}</b>;
const Card = () => <p>card <Button>ok</Button></p>;`, draws('card ok')],

  ['page first, small pieces after', 'jsx', code`
function Page() { return <p>page <Tag /></p>; }
function Tag() { return <i>tag</i>; }`, draws('page tag')],

  ['bare markup, no component', 'jsx', code`
<div className="card">
  <h2>Just markup</h2>
</div>`, draws('Just markup')],

];

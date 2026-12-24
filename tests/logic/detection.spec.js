const { test, expect } = require('../support/venice');
const { readBlock, titleFor } = require('../support/script');
const unlabelled = require('../snippets/unlabelled');
const react = require('../snippets/react');
const longer = require('../snippets/longer');
const logging = require('../snippets/logging');
const { code } = require('../snippets/code');

const FAMILY = { html: 'html', svg: 'html', jsx: 'react', tsx: 'react', js: 'script', ts: 'script', css: 'css' };

function judge(text, label = '') {
  const { lang, kind, whole } = readBlock(label, text);
  return { lang, kind, whole };
}

test.describe('code without a language label', () => {
  for (const [name, family, whole, text] of unlabelled) {
    test(name, () => {
      const seen = judge(text);
      expect(FAMILY[seen.lang] || 'none').toBe(family);
      expect(seen.whole, 'runs on its own').toBe(whole);
    });
  }
});

test('programs count as programs, with and without a label', () => {
  const programs = [...react, ...longer, ...logging].filter(([name]) => !['nothing to show', 'no output'].includes(name));
  for (const [name, label, text] of programs) {
    if (label && label !== 'typescript') expect(judge(text, label).whole, `${name}, labelled`).toBe(true);
    expect(judge(text).whole, `${name}, without a label`).toBe(true);
  }
});

test('names in the list say what a block is', () => {
  for (const [name, lang, text] of [
    ['My Page', 'html', '<!DOCTYPE html>\n<html><head><title>My  Page</title></head></html>'],
    ['Weather card', 'jsx', "// Weather card\nimport React from 'react';\nexport default function WeatherCard() { return <p>x</p>; }"],
    ['Timer', 'jsx', "import {\n  useState,\n} from 'react';\n\nexport default function Timer() { return <p>{1}</p>; }"],
    ['Welcome home', 'jsx', "'use client'\nexport const Hero = () => <section><h1 className=\"t\">Welcome home</h1></section>"],
    ['const WIN = [[0,1,2]];', 'js', "(() => {\n  'use strict';\n\n  const WIN = [[0,1,2]];\n})();"],
    ['Fibonacci numbers', 'python', '# Fibonacci numbers\ndef fib(n):\n    pass'],
    ['Buttons', 'css', '/* Buttons */\n.btn { color: red }'],
    ['Types', 'ts', "import x from './x';\n\n/* ------- *\n * Types\n * ------- */\n\ntype Player = 1 | 2;"],
    ['Board', 'jsx', '/* ======= *\n * Styles\n * ======= */\nexport default function Board() { return <p>x</p>; }'],
    ['Settings', 'js', '// =========\n// Settings\n// =========\nlet speed = 3;'],
    ['* {', 'css', '* {\n  margin: 0;\n}'],
  ]) expect(titleFor(text, lang)).toBe(name);
});

test('text that mentions code is not code', () => {
  expect(judge(code`
Open the document in a new window, then press save.
This is only a function of time.`)).toEqual({ lang: 'text', kind: null, whole: false });
});

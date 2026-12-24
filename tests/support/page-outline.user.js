// ==UserScript==
// @name         Venice page outline (one-time helper)
// @namespace    venice-sandbox
// @version      1
// @description  Copies how Venice's chat page is built: names of elements and sizes, none of the text in your chat. Delete it after using it once.
// @match        https://venice.ai/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

// It only does something when you tap its button, and it sends nothing anywhere.
(() => {
  'use strict';

  const MAX = 15000;
  // The only words it copies: labels of Venice's own buttons and the names of languages
  const LABEL = /^(?:thought process|thinking|thoughts?|reasoning|copy|copy code|copied|download|share|retry|regenerate|edit|read aloud|text|plaintext|code|tsx?|jsx?|typescript|javascript|html|css|json|bash|markdown)$/i;
  const THOUGHT = /^(?:thought process|thinking|thoughts?|reasoning)\b.{0,20}$/i;

  const textOf = (el) => el.textContent.trim();
  const headings = () => Array.from(document.body.querySelectorAll('button, summary, p, span, div, h1, h2, h3, h4, h5, h6'))
    .filter((el) => !el.closest('pre') && THOUGHT.test(textOf(el)) && !Array.from(el.children).some((child) => THOUGHT.test(textOf(child))));

  function nameOf(el) {
    const attributes = Array.from(el.attributes).filter(({ name }) => /^(?:id|role|open|hidden|data-|aria-)/.test(name)).map(({ name, value }) => {
      const isSafe = /^[\w:.-]{0,30}$/.test(value) && !/^aria-(?:label|description)$/.test(name);
      return `[${name}${value ? `=${isSafe ? value.replace(/[0-9a-f]{8,}[0-9a-f-]*/gi, '#') : LABEL.test(value.trim()) ? `"${value.trim()}"` : '…'}` : ''}]`;
    });
    return `${el.tagName.toLowerCase()}${Array.from(el.classList, (name) => `.${name}`).join('')}${attributes.join('')}`;
  }

  function lookOf(el) {
    const style = getComputedStyle(el);
    return [
      `${el.offsetHeight}px`,
      style.display === 'none' && 'display none',
      style.visibility === 'hidden' && 'invisible',
      parseFloat(style.borderLeftWidth) > 0 && 'line on the left',
      el.style.cssText && `style: ${el.style.cssText.slice(0, 80)}`,
    ].filter(Boolean).join(', ');
  }

  function build() {
    const codes = Array.from(document.querySelectorAll('pre'));
    const thoughts = headings();
    const marks = [...codes, ...thoughts];
    const isKey = (el) => marks.some((mark) => el.contains(mark));
    const count = (selector) => `${selector} ${document.querySelectorAll(selector).length}`;
    const out = [`outline 1 | ${['pre', '.assistant', '.assistant-content', '.user', '.codeblock', '.code-block-header', 'details', '[aria-expanded]'].map(count).join(' | ')} | thought headings ${thoughts.length} | ${navigator.userAgent}`];
    if (!marks.length) return `${out[0]}\nNo code and no thinking on this page.`;

    let root = marks[0];
    while (!marks.every((mark) => root.contains(mark))) root = root.parentElement;
    if (root.matches('pre')) root = root.parentElement;
    const chain = [];
    for (let el = root; el && el !== document.documentElement; el = el.parentElement) chain.unshift(nameOf(el));
    chain.forEach((name, i) => out.push(`${'>'.repeat(i + 1)} ${name}`));

    let shown = 0;
    const isCodeBox = (el) => { const inside = el.querySelectorAll('pre'); return inside.length === 1 && textOf(el).length - textOf(inside[0]).length < 60; };
    const say = (depth, text) => out.push(`${' '.repeat(depth)}${text}`);
    const words = (el) => (LABEL.test(textOf(el)) ? `"${textOf(el)}"` : `${textOf(el).length} letters`);

    // Everything inside a code block, down to the code itself
    function showBox(el, depth) {
      say(depth, `${nameOf(el)} ${el.matches('pre, code') ? `${el.textContent.split('\n').length} lines` : words(el)}`);
      if (el.matches('code')) {
        const [first] = el.children;
        if (first) say(depth + 1, `${el.children.length} × ${nameOf(first)}, ${el.querySelectorAll('*').length} elements in it`);
      } else for (const child of el.children) showBox(child, depth + 1);
    }

    function show(el, depth) {
      const children = Array.from(el.children);
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        if (!isKey(child)) {
          let n = 1;
          let size = textOf(child).length;
          while (children[i + n] && !isKey(children[i + n]) && nameOf(children[i + n]) === nameOf(child)) { size += textOf(children[i + n]).length; n += 1; }
          say(depth, `${nameOf(child)}${n > 1 ? ` ×${n}, ${size} letters` : ` ${words(child)}`}`);
          i += n - 1;
        } else if (isCodeBox(child)) {
          shown += 1;
          if (shown <= 2) showBox(child, depth);
          else say(depth, `${nameOf(child)} = code block, ${child.querySelector('pre').textContent.split('\n').length} lines`);
        } else {
          say(depth, `${nameOf(child)} (${lookOf(child)})${thoughts.includes(child) ? ' <-- THOUGHT HEADING' : ''}`);
          show(child, depth + 1);
        }
      }
    }
    show(root, 1);
    const text = out.join('\n');
    // The latest answers say most.
    return text.length > MAX ? `${text.slice(0, 3000)}\n… ${text.length - MAX} letters left out …\n${text.slice(-(MAX - 3000))}` : text;
  }

  const button = document.createElement('button');
  button.textContent = 'Copy page outline';
  Object.assign(button.style, {
    position: 'fixed', top: '64px', left: '50%', transform: 'translateX(-50%)', zIndex: 2147483647, padding: '12px 18px',
    font: '600 15px system-ui, sans-serif', color: '#fff', background: '#0f766e', border: '0', borderRadius: '10px', boxShadow: '0 4px 16px rgba(0,0,0,.5)',
  });
  button.addEventListener('click', async () => {
    let text;
    try { text = build(); } catch (error) { text = `The outline failed: ${error.message}\n${error.stack}`; }
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied. Paste it to Claude.';
    } catch {
      // Then it can be copied by hand.
      const box = document.createElement('textarea');
      box.value = text;
      Object.assign(box.style, { position: 'fixed', inset: '120px 12px 12px', zIndex: 2147483647, font: '12px monospace', color: '#000', background: '#fff' });
      document.body.append(box);
      box.select();
      button.textContent = 'Copy the text below by hand.';
    }
  });
  document.body.append(button);
})();

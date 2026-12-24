// ==UserScript==
// @name         Venice Live Code Sandbox
// @namespace    local.venice.sandbox
// @version      1.2.2
// @description  Sandboxed live preview drawer (including interactive Node CLI terminal) for code blocks on venice.ai
// @match        https://venice.ai/*
// @match        https://*.venice.ai/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';
  if (window.__veniceSandboxLoaded) return;
  window.__veniceSandboxLoaded = true;

  const REACT_CDN =
    '<script crossorigin src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"><\/script>' +
    '<script crossorigin src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"><\/script>' +
    '<script crossorigin src="https://unpkg.com/@babel/standalone@7.29.9/babel.min.js"><\/script>';

  const TAILWIND_CDN = '<script src="https://cdn.tailwindcss.com/3.4.17"><\/script>';

  const EXT_MAP = {
    html: 'html', svg: 'svg', jsx: 'jsx', css: 'css', js: 'js', ts: 'ts',
    python: 'py', json: 'json', bash: 'sh', markdown: 'md', sql: 'sql',
    yaml: 'yml', xml: 'xml',
  };

  const LANG_ALIASES = {
    html: 'html', htm: 'html', xhtml: 'html', svg: 'svg',
    jsx: 'jsx', tsx: 'tsx', react: 'jsx',
    css: 'css', scss: 'css', less: 'css',
    js: 'js', javascript: 'js', mjs: 'js', cjs: 'js',
    ts: 'ts', typescript: 'ts',
    py: 'python', python: 'python', python3: 'python',
    bash: 'bash', sh: 'bash', shell: 'bash', zsh: 'bash',
    json: 'json', md: 'markdown', markdown: 'markdown',
    yaml: 'yaml', yml: 'yaml', sql: 'sql', xml: 'xml',
  };

  const SUPPORTED_NODE_MODULES = new Set([
    'readline',
    'node:readline',
    'readline/promises',
    'node:readline/promises',
  ]);

  const CSS_DEMO = `<div style="padding:24px;font-family:sans-serif">
  <h1>Heading 1</h1><h2>Heading 2</h2>
  <p>Paragraph with a <a href="#">link</a>, <strong>bold</strong>, and <em>italic</em> text.</p>
  <button>Primary button</button> <button disabled>Disabled button</button>
  <div style="margin:12px 0"><input type="text" placeholder="Text input"> <select><option>Option 1</option><option>Option 2</option></select></div>
  <div class="card"><h3>Card</h3><p>Card content goes here.</p></div>
  <ul><li>List item one</li><li>List item two</li></ul>
  <table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody><tr><td>Alpha</td><td>1</td></tr><tr><td>Beta</td><td>2</td></tr></tbody></table>
</div>`;

  /* -------------------------------------------------- detection */

  function stripComments(code) {
    return code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  }

  function extractModuleSpecifiers(code) {
    const stripped = stripComments(code);
    const specs = [];
    let m;
    const reqRe = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((m = reqRe.exec(stripped))) specs.push(m[1]);
    const impRe = /(?:^|\n)\s*import\b[^;\n]{0,240}\bfrom\s+['"]([^'"]+)['"]/g;
    while ((m = impRe.exec(stripped))) specs.push(m[1]);
    const sideRe = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;
    while ((m = sideRe.exec(stripped))) specs.push(m[1]);
    const dynRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((m = dynRe.exec(stripped))) specs.push(m[1]);
    return Array.from(new Set(specs));
  }

  function getUnsupportedModules(code) {
    return extractModuleSpecifiers(code).filter((s) => !SUPPORTED_NODE_MODULES.has(s));
  }

  function hasLocalImport(code) {
    return extractModuleSpecifiers(code).some((s) => s.startsWith('./') || s.startsWith('../'));
  }

  function looksLikeCliNodeJs(code) {
    const stripped = stripComments(code);
    const hasReadline = extractModuleSpecifiers(code).some((s) => SUPPORTED_NODE_MODULES.has(s));
    const hasCliProcess = /\bprocess\.(?:stdin|stdout|stderr|exit)\b/.test(stripped);
    return hasReadline || hasCliProcess;
  }

  function looksLikeNodeJs(code) {
    const stripped = stripComments(code);
    return (
      extractModuleSpecifiers(code).length > 0 ||
      /(?:^|\n)\s*module\.exports\s*=/.test(stripped) ||
      /\bprocess\.(?:env|argv|exit|stdin|stdout|stderr|cwd)\b/.test(stripped)
    );
  }

  function looksLikeJsx(code) {
    const stripped = stripComments(code);
    return (
      /(?:^|\n)\s*import\b[^;]{0,200}\bfrom\s+['"]react['"]/.test(stripped) ||
      /\bexport\s+default\s+function\s+[A-Z]\w*/.test(stripped) ||
      (/\breturn\s*\(\s*<[A-Za-z]/.test(stripped) && /<\/[A-Za-z]/.test(stripped))
    );
  }

  function looksLikeDomJs(code) {
    const stripped = stripComments(code);
    return /\b(document|window|localStorage|sessionStorage|querySelector|getElementById|addEventListener|ReactDOM|createRoot|requestAnimationFrame)\b/.test(stripped);
  }

  function detectLang(codeEl, preEl, code) {
    const candidates = [
      codeEl?.getAttribute('data-language'),
      codeEl?.getAttribute('data-lang'),
      preEl?.getAttribute('data-language'),
      preEl?.getAttribute('data-lang'),
    ];
    const cls = `${codeEl?.className || ''} ${preEl?.className || ''}`;
    const clsMatch = /(?:language|lang)-([a-z0-9+#-]+)/i.exec(cls);
    if (clsMatch) candidates.unshift(clsMatch[1]);

    for (const raw of candidates) {
      const key = String(raw || '').trim().toLowerCase();
      if (key && key in LANG_ALIASES) return LANG_ALIASES[key];
      if (key) return key;
    }

    const t = code.trim();
    if (/^<!doctype\s+html/i.test(t) || /<html[\s>]/i.test(t)) return 'html';
    if (/^<svg[\s>]/i.test(t) && /<\/svg>\s*$/i.test(t)) return 'svg';
    if (/\b(?:ReactDOM\.createRoot|export\s+default\s+function\s+[A-Z]|import\s+React)\b/.test(t) || looksLikeJsx(t)) return 'jsx';
    if (/<(div|section|main|header|button|form|style)[\s>]/i.test(t) && /<\/[a-z]+>/i.test(t) && !looksLikeNodeJs(t)) return 'html';
    if (!/^[[{]/.test(t) && /^(?:body|html|:root|\.[a-z_-]+|#[a-z_-]+)\s*\{[^}]*:[^;}]+;/i.test(t)) return 'css';
    if (looksLikeNodeJs(t) || looksLikeDomJs(t)) return 'js';
    if (/^\s*\/\/[^\n]*\.(?:m|c)?js\b/i.test(t)) return 'js';
    if (
      /\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=|\bfunction\s+[A-Za-z_$][\w$]*\s*\(|\bconsole\.(?:log|warn|error)\s*\(/.test(t) &&
      !/\b(?:fn|pub\s+fn)\s+\w+\s*\(/.test(t)
    ) {
      return 'js';
    }
    return 'text';
  }

  function previewKindFor(lang, code) {
    if (lang === 'html') return 'html';
    if (lang === 'svg') return 'svg';
    if (lang === 'jsx' || lang === 'tsx') return 'jsx';
    if (lang === 'ts' && looksLikeJsx(code)) return 'jsx';
    if (lang === 'css') return 'css';
    if (lang === 'js') {
      if (hasLocalImport(code)) return null;
      if (looksLikeJsx(code)) return 'jsx';
      if (getUnsupportedModules(code).length > 0) return null;
      if (looksLikeCliNodeJs(code)) return 'node-cli';
      if (looksLikeNodeJs(code)) return null;
      return looksLikeDomJs(code) ? 'js' : 'js-console';
    }
    if (/^\s*<svg[\s>]/i.test(code)) return 'svg';
    if (/^\s*<!doctype\s+html/i.test(code) || /<html[\s>]/i.test(code)) return 'html';
    return null;
  }

  function unpreviewableReason(lang, code) {
    if (lang === 'js' && hasLocalImport(code)) {
      return "This script imports local files (./ or ../), so it can't run standalone in a single-file sandbox.";
    }
    if (lang === 'js') {
      const unsupported = getUnsupportedModules(code);
      if (unsupported.length > 0) {
        return `This script uses unsupported Node/external module(s) (${unsupported.join(', ')}), so it can't run in the built-in browser terminal.`;
      }
      if (looksLikeNodeJs(code)) {
        return "This looks like Node.js code (uses process.env/argv/cwd or module.exports), so it can't run inside a browser iframe.";
      }
    }
    if (lang === 'ts') {
      return 'TypeScript blocks need compilation before running in a browser - showing source code.';
    }
    return `Preview isn't available for "${lang}" blocks - showing source code.`;
  }

  // A name for the list: a title or heading, a comment on the first line, the component, or the first telling line.
  function titleFor(code, lang) {
    for (const tag of ['title', 'h1', 'h2', 'h3']) {
      const found = new RegExp(`<${tag}\\b[^>]*>\\s*([^<{}]{1,60}?)\\s*</${tag}>`, 'i').exec(code);
      if (found) return found[1].replace(/\s+/g, ' ');
    }
    const isScript = ['js', 'jsx', 'ts', 'tsx'].includes(lang);
    const body = isScript ? code.replace(/^[ \t]*import\b[^'"]*['"][^'"]*['"];?/gm, '') : code;
    const lines = body.split('\n').map((line) => line.trim()).filter(Boolean);
    const comment = /^(?:\/\/+|\/\*+|<!--|--|#(?=\s))\s*(.*?)\s*(?:\*\/|-->)?$/.exec(lines[0] || '');
    if (comment && /\w{2}/.test(comment[1]) && !/^(?:eslint|@ts-|prettier)/.test(comment[1])) return comment[1].slice(0, 48);
    const main = isScript && /\bexport\s+default\s+(?:(?:async\s+)?(?:function|class)\s+)?([A-Z][\w$]*)/.exec(code);
    if (main) return main[1];
    // Lines that say nothing about the program: 'use client', (() => {, (function () {
    const opener = /^(?:['"]use \w+['"]|[;(]*(?:async\s*)?(?:function\s*)?\(\)\s*(?:=>\s*)?\{$)/;
    const first = lines.find((line) => !(isScript && opener.test(line))) || code.trim();
    return first.slice(0, 48) || `${lang} block`;
  }

  // Replies often quote pieces of a program next to the program itself. A piece is code that
  // stops halfway, or that would run without showing anything.
  function looksWhole(code, kind) {
    if (!kind) return false;
    if (kind === 'html' || kind === 'svg' || kind === 'css') return true;
    const stripped = stripComments(code);
    if (stripped.split('{').length !== stripped.split('}').length) return false;
    if (kind === 'js-console') return /\bconsole\.\w+\s*\(/.test(stripped);
    if (kind !== 'jsx') return true;
    if (/^\s*</.test(stripped) || /\bcreateRoot\s*\(|\bReactDOM\.render\s*\(/.test(stripped)) return true;
    const hasMarkup = /<\/[A-Za-z>]|\/>|\bcreateElement\s*\(/.test(stripped);
    return hasMarkup && /\bexport\s+default\b|\b(?:function|class|const|let|var)\s+[A-Z]/.test(stripped);
  }

  function looksTailwind(code) {
    const attrs = code.match(/class(?:Name)?\s*=\s*["'`][^"'`]*["'`]/g);
    if (!attrs) return false;
    return /\b(flex|grid|hidden|items-center|justify-center|justify-between|gap-\d|p[xytblr]?-\d|m[xytblr]?-\d|w-\d|h-\d|text-(?:xs|sm|base|lg|xl|\d?xl)|font-(?:bold|semibold|medium|mono)|bg-(?:slate|gray|zinc|neutral|white|black|indigo|blue|emerald|rose|amber|violet)|rounded|shadow|max-w-|min-h-)\b/.test(
      attrs.join(' ')
    );
  }

  /* -------------------------------------------------- console output */

  // The functions in this section and the React runner run inside the preview frame, not on
  // Venice's page. buildDoc() copies their source into the document, so they can only use
  // each other and the frame's own globals. Keep closing script tags and HTML comment
  // openers out of them.

  // Text for one console call, much as Node would print it.
  function formatLog(args) {
    const MAX_TEXT = 10000;
    const MAX_ITEMS = 100;
    const MAX_DEPTH = 6;
    let budget = 1000; // values per call, so huge or heavily shared data can't hang the preview

    const clip = (text) => (text.length > MAX_TEXT
      ? `${text.slice(0, MAX_TEXT)}… (${text.length - MAX_TEXT} more characters)` : text);

    const quote = (text) => {
      const json = JSON.stringify(clip(text));
      return text.includes("'") ? json : `'${json.slice(1, -1).replace(/\\"/g, '"')}'`;
    };

    // Firefox leaves the message out of error.stack, so put the text together from its parts,
    // with only the lines that point into the snippet itself.
    function showError(error) {
      const places = [];
      for (const line of String(error.stack || '').split('\n')) {
        const frame = /^\s*(?:at (?:async )?(?:(.+?) \()?|(.*?)@)(.*?):(\d+):\d+\)?$/.exec(line);
        if (!frame || !/(?:^about:srcdoc|\bsnippet\.\w+)$/.test(frame[3])) continue;
        const name = (frame[1] || frame[2] || '').replace(/^async\*/, '').replace(/<$/, '').split('/').pop();
        places.push(`\n    at ${name ? `${name}, ` : ''}line ${frame[4]}`);
        if (!name || places.length === 4) break;
      }
      return `${error.name || 'Error'}: ${error.message}${places.join('')}`;
    }

    function showNode(node) {
      if (node.nodeType === 1) return clip(node.cloneNode(false).outerHTML.replace(/><\/[\w-]+>$/, '>'));
      return node.nodeType === 3 ? `#text ${quote(node.data)}` : node.nodeName;
    }

    function show(value, depth, parents) {
      budget -= 1;
      if (typeof value === 'string') return depth ? quote(value) : clip(value);
      if (typeof value === 'bigint') return `${value}n`;
      if (typeof value === 'function') {
        const kind = /^class\b/.test(Function.prototype.toString.call(value)) ? 'class' : 'Function';
        return `[${kind} ${value.name || '(anonymous)'}]`;
      }
      if (value === null || typeof value !== 'object') return Object.is(value, -0) ? '-0' : String(value);
      if (parents.includes(value)) return '[Circular]';
      if (value instanceof Error) return showError(value);
      if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
      if (value instanceof RegExp) return String(value);
      if (value instanceof Node) return showNode(value);

      const isMap = value instanceof Map;
      const isSet = value instanceof Set;
      const isList = Array.isArray(value) || (ArrayBuffer.isView(value) && 'length' in value) ||
        value instanceof NodeList || value instanceof HTMLCollection;
      const proto = Object.getPrototypeOf(value);
      const type = (proto && proto !== Object.prototype && proto.constructor && proto.constructor.name) || '';
      const keys = isMap || isSet || isList ? null : Object.keys(value);
      const size = keys ? keys.length : isList ? value.length : value.size;
      const label = keys ? (type && `${type} `) : type === 'Array' ? '' : `${type}(${size}) `;
      const [open, close] = isList ? '[]' : '{}';
      if (!size) return label + open + close;
      if (depth >= MAX_DEPTH || budget <= 0) return `[${type || 'Object'}]`;

      const inside = [...parents, value];
      const items = [];
      for (const entry of keys || value) {
        if (items.length === MAX_ITEMS || budget <= 0) break;
        if (isMap) items.push(`${show(entry[0], depth + 1, inside)} => ${show(entry[1], depth + 1, inside)}`);
        else if (!keys) items.push(show(entry, depth + 1, inside));
        else {
          const own = Object.getOwnPropertyDescriptor(value, entry);
          const key = /^[A-Za-z_$][\w$]*$/.test(entry) ? entry : quote(entry);
          items.push(`${key}: ${own && own.get ? '[Getter]' : show(value[entry], depth + 1, inside)}`);
        }
      }
      if (items.length < size) items.push(`… ${size - items.length} more`);

      const oneLine = `${label}${open} ${items.join(', ')} ${close}`;
      if (oneLine.length <= 72 && !oneLine.includes('\n')) return oneLine;
      const rows = []; // short list items share a row, everything else gets its own
      for (const item of items) {
        const last = rows[rows.length - 1];
        if (isList && last && item.length <= 20 && last.length + item.length <= 68 && !(last + item).includes('\n')) {
          rows[rows.length - 1] = `${last}, ${item}`;
        } else rows.push(item);
      }
      return `${label}${open}\n${rows.map((row) => `  ${row.replace(/\n/g, '\n  ')}`).join(',\n')}\n${close}`;
    }

    const safely = (value, depth) => {
      try { return show(value, depth, []); } catch (e) { return '[Unreadable value]'; }
    };

    // console.log('%s is %d', name, age) and console.log('%cStyled', 'color: red')
    let list = Array.from(args);
    if (typeof list[0] === 'string' && list.length > 1) {
      const rest = list.slice(1);
      const text = list[0].replace(/%([sdifoOc%])/g, (match, code) => {
        if (code === '%') return '%';
        if (!rest.length) return match;
        const value = rest.shift();
        if (code === 'c') return '';
        if (code === 'd') return String(Number(value));
        if (code === 'i') return String(parseInt(value, 10));
        if (code === 'f') return String(parseFloat(value));
        return safely(value, typeof value === 'string' && code === 's' ? 0 : 1);
      });
      list = [text, ...rest];
    }
    return list.map((value) => safely(value, 0)).join(' ');
  }

  // Text for an error nothing caught.
  function formatCrash(event) {
    if (!event.error) {
      return /^Script error/.test(event.message) ? 'A script from another site failed. The browser hides the details.' : String(event.message);
    }
    const text = `Uncaught ${formatLog([event.error])}`;
    // Syntax errors carry no stack, only the event says where they are.
    const placed = /\n {4}at .*line \d+/.test(text) || !/(?:^about:srcdoc|\bsnippet\.\w+)$/.test(event.filename);
    return placed ? text : `${text}\n    at line ${event.lineno}`;
  }

  // Sends everything printed to the console to print(level, text).
  function wrapConsole(print) {
    const timers = {};
    const counts = {};
    let indent = '';
    const say = (level, text) => print(level, indent + text.replace(/\n/g, `\n${indent}`));

    function table(data) {
      if (data === null || typeof data !== 'object') return formatLog([data]);
      const entries = data instanceof Map ? Array.from(data) : Object.entries(data);
      const rows = entries.slice(0, 100).map(([key, row]) => [String(key), row !== null && typeof row === 'object' ? row : { Value: row }]);
      const columns = Array.from(new Set(rows.flatMap(([, row]) => Object.keys(row))));
      const cells = [['', ...columns], ...rows.map(([key, row]) => [key, ...columns.map((c) => (c in row ? formatLog([row[c]]) : ''))])];
      const widths = cells[0].map((_, i) => Math.max(...cells.map((line) => line[i].length)));
      return cells.map((line) => line.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
    }

    const methods = {
      log: (...args) => say('log', formatLog(args)),
      debug: (...args) => say('log', formatLog(args)),
      info: (...args) => say('info', formatLog(args)),
      warn: (...args) => say('warn', formatLog(args)),
      error: (...args) => say('error', formatLog(args)),
      dir: (value) => say('log', formatLog([value])),
      table: (data) => say('log', table(data)),
      group: (...args) => { if (args.length) say('log', formatLog(args)); indent += '  '; },
      groupEnd: () => { indent = indent.slice(2); },
      assert: (ok, ...args) => { if (!ok) say('error', formatLog(['Assertion failed', ...args])); },
      count: (name = 'default') => { counts[name] = (counts[name] || 0) + 1; say('log', `${name}: ${counts[name]}`); },
      time: (name = 'default') => { timers[name] = performance.now(); },
      timeEnd: (name = 'default') => {
        if (name in timers) say('log', `${name}: ${(performance.now() - timers[name]).toFixed(1)} ms`);
        delete timers[name];
      },
      clear: () => print('clear', ''),
    };
    methods.groupCollapsed = methods.group;

    Object.keys(methods).forEach((name) => {
      const native = typeof console[name] === 'function' ? console[name].bind(console) : () => {};
      console[name] = (...args) => {
        // print() answers false in a flood; then spare the browser's own console as well.
        if (methods[name](...args) !== false) native(...args);
      };
    });
  }

  // Runs before anything else in a preview: collects console output and errors, and stands
  // in for browser storage, which the locked-down frame doesn't allow.
  function captureConsole() {
    const MAX_LINES = 1000;
    const MAX_SIZE = 200000;
    let lines = [];
    let size = 0;
    let skipped = 0;
    let timer = 0;

    const send = (message) => {
      try { parent.postMessage({ __vcs: 1, ...message }, '*'); } catch (e) { /* nobody to tell */ }
    };

    // Lines go out together, ten times a second. In a flood the oldest are dropped, errors last.
    function flush() {
      const batch = { lines, skipped };
      lines = [];
      size = skipped = timer = 0;
      if (window.__vcsPrint) window.__vcsPrint(batch.lines, batch.skipped);
      else send({ type: 'console', ...batch });
    }

    function print(level, text) {
      if (level === 'warn' && text.startsWith('cdn.tailwindcss.com should not be used in production')) return true;
      lines.push([level, text]);
      size += text.length;
      const flooding = lines.length > MAX_LINES || size > MAX_SIZE;
      while (lines.length > 1 && (lines.length > MAX_LINES || size > MAX_SIZE)) {
        const oldest = Math.max(0, lines.findIndex((line) => line[0] !== 'error'));
        size -= lines.splice(oldest, 1)[0][1].length;
        skipped += 1;
      }
      if (!timer) timer = setTimeout(flush, 100);
      return !flooding;
    }

    function makeMemStorage() {
      let mem = {};
      return {
        getItem: (k) => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
        setItem: (k, v) => { mem[k] = String(v); },
        removeItem: (k) => { delete mem[k]; },
        clear: () => { mem = {}; },
        key: (i) => Object.keys(mem)[i] || null,
        get length() { return Object.keys(mem).length; },
      };
    }
    ['localStorage', 'sessionStorage'].forEach((name) => {
      try {
        window[name].setItem('__vcs_t', '1');
        window[name].removeItem('__vcs_t');
      } catch (e) {
        try { Object.defineProperty(window, name, { value: makeMemStorage() }); } catch (e2) { /* keep the browser's own error */ }
      }
    });

    wrapConsole(print);
    window.addEventListener('error', (event) => print('error', formatCrash(event)));
    window.addEventListener('unhandledrejection', (event) => print('error', `Unhandled rejection: ${formatLog([event.reason])}`));
    send({ type: 'ready' });
  }

  // The whole page for plain JavaScript that only prints: shows the output in the preview itself.
  function consolePage() {
    const MAX_ROWS = 2000;
    const out = document.getElementById('__vc_out');
    let note = null;

    const makeRow = (level, text) => {
      const row = document.createElement('div');
      row.style.color = { error: '#ff9d9d', warn: '#ffd68a', note: '#8c95ab' }[level] || '';
      row.textContent = text;
      return row;
    };

    window.__vcsPrint = (lines, skipped) => {
      if (note) note.remove();
      const batch = document.createDocumentFragment();
      if (skipped) batch.append(makeRow('note', `… ${skipped.toLocaleString()} earlier lines skipped`));
      for (const [level, text] of lines) {
        if (level === 'clear') {
          batch.replaceChildren();
          out.replaceChildren();
        } else batch.append(makeRow(level, text));
      }
      out.append(batch);
      while (out.childElementCount > MAX_ROWS) out.firstChild.remove();
    };

    window.__vcsRun = async (main) => {
      try { await main(); } catch (error) { console.error(error); }
      setTimeout(() => {
        if (out.childElementCount) return;
        note = makeRow('note', 'Finished with no console output.');
        out.append(note);
      }, 150);
    };
  }

  // The snippet, as sourceTag() stored it.
  function readSource() {
    return document.getElementById('__vcs_source').textContent.replace(/^\n/, '').replace(/<\\(?=\/script|!--)/gi, '<');
  }

  // Runs the snippet through a script element: no eval, and line numbers match the code.
  function runSnippet(before, after) {
    const script = document.createElement('script');
    script.text = `${before}${readSource()}\n${after}\n//# sourceURL=snippet.js`;
    document.body.append(script);
  }

  /* -------------------------------------------------- React runner */

  function reactRunner(source, lang) {
    // React's production build reports mistakes by number. These are the common ones.
    const REACT_ERRORS = {
      31: 'Objects are not valid as a React child (found: %s). If you meant to render a collection of children, use an array instead.',
      62: 'The `style` prop expects a mapping from style properties to values, not a string.',
      130: 'Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: %s.%s',
      137: '%s is a void element tag and must neither have `children` nor use `dangerouslySetInnerHTML`.',
      185: 'Maximum update depth exceeded. React limits the number of nested updates to prevent infinite loops.',
      200: 'Target container is not a DOM element.',
      299: 'createRoot(...): Target container is not a DOM element.',
      300: 'Rendered fewer hooks than expected. This may be caused by an accidental early return statement.',
      301: 'Too many re-renders. React limits the number of renders to prevent an infinite loop.',
      310: 'Rendered more hooks than during the previous render.',
      321: 'Invalid hook call. Hooks can only be called inside of the body of a function component.',
    };

    const SYNTAX_ERROR = "This code has a syntax error, so it can't run";

    function showProblem(title, detail) {
      if (document.getElementById('__vcs_problem')) return;
      const box = document.createElement('div');
      box.id = '__vcs_problem';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'margin:16px;padding:12px 14px;border:1px solid #fca5a5;border-radius:8px;background:#fef2f2;color:#7f1d1d;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
      const heading = document.createElement('strong');
      heading.textContent = title;
      const body = document.createElement('pre');
      body.style.cssText = 'margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
      body.textContent = detail;
      box.append(heading, body);
      document.body.prepend(box);
    }

    function explain(error) {
      let text = String((error && error.message) || error);
      const known = /Minified React error #(\d+)\S*(?:[^?]*\?(\S+))?/.exec(text);
      if (known && REACT_ERRORS[known[1]]) {
        const details = new URLSearchParams(known[2] || '').getAll('args[]');
        text = REACT_ERRORS[known[1]].replace(/%s/g, () => details.shift() || '');
      }
      const line = /snippet\.jsx:(\d+)/.exec((error && error.stack) || '');
      return line ? `${text}\n(line ${line[1]})` : text;
    }

    function showCrash(error, hint) {
      if (error && error.vcsMissing) showProblem("This snippet can't run in a preview", explain(error));
      else showProblem('This code hit an error while running', explain(error) + (hint || ''));
    }

    if (!window.React || !window.ReactDOM || !window.Babel) {
      const reason = 'React or Babel could not be downloaded from unpkg.com. Check your connection, or whether an ad blocker is blocking that site.';
      showProblem("This preview couldn't load", reason);
      console.error(reason);
      return;
    }

    /* ---- draw errors in the preview instead of leaving it blank ---- */

    let mounted = false;
    let missingProps = false;

    class Guard extends React.Component {
      constructor(props) {
        super(props);
        this.state = { failed: false };
      }
      static getDerivedStateFromError() {
        return { failed: true };
      }
      componentDidCatch(error) {
        showCrash(error, missingProps && '\n\nThis component expects props, and the preview shows it without any.');
      }
      render() {
        return this.state.failed ? null : this.props.children;
      }
    }

    const guard = (node) => React.createElement(Guard, null, node);
    const { createRoot, render } = ReactDOM;
    ReactDOM.createRoot = (...args) => {
      mounted = true;
      const root = createRoot(...args);
      const draw = root.render.bind(root);
      root.render = (node) => draw(guard(node));
      return root;
    };
    ReactDOM.render = (node, ...rest) => {
      mounted = true;
      return render(guard(node), ...rest);
    };

    /* ---- imports and exports ---- */

    // Stands in for something the preview doesn't have. Harmless unless the snippet uses it.
    function unavailable(message) {
      const stop = () => { throw Object.assign(new Error(message), { vcsMissing: true }); };
      return new Proxy(function () {}, { get: stop, apply: stop, construct: stop });
    }

    function load(from, name) {
      const lib = { react: React, 'react-dom': ReactDOM, 'react-dom/client': ReactDOM }[from];
      if (lib) {
        if (name === 'default' || name === '*') return lib;
        if (name in lib) return lib[name];
        return unavailable(`This snippet needs "${name}", which isn't in React ${React.version}, the version previews use.`);
      }
      if (/\.(?:css|scss|sass|less)$/.test(from)) return {};
      if (/\.(?:svg|png|jpe?g|gif|webp|avif)$/.test(from)) return '';
      if (/^(?:\.|@\/|~\/)/.test(from)) {
        return unavailable(`This snippet needs "${from}", which is in another file. A preview can only run one file.`);
      }
      return unavailable(`This snippet needs the "${from}" package, which previews can't load.`);
    }

    let mountsItself = false;
    let fallback = null;

    // Babel plugin: turns module syntax into plain code, since a preview has no modules.
    function adaptModules({ types: t }) {
      const api = (name) => t.memberExpression(t.identifier('__vcs'), t.identifier(name));
      const setMain = (value) => t.expressionStatement(t.assignmentExpression('=', api('main'), value));
      const nameOf = (node) => (node.type === 'StringLiteral' ? node.value : node.name);

      const isComponentValue = (path) =>
        path.isFunction() || path.isClass() ||
        (path.isCallExpression() && /(?:^|\.)(?:memo|forwardRef)$/.test(path.get('callee').toString()));

      const drawsSomething = (path) => {
        let found = false;
        path.traverse({
          JSX(p) { found = true; p.stop(); },
          CallExpression(p) { if (/(?:^|\.)createElement$/.test(p.get('callee').toString())) { found = true; p.stop(); } },
        });
        return found;
      };

      // With no default export: App, then an exported component, then one nothing else uses.
      function pickFallback(program) {
        const found = [];
        const consider = (path, id, exported) => {
          if (!id || !/^[A-Z]/.test(id.name) || !(id.name === 'App' || drawsSomething(path))) return;
          const binding = program.scope.getBinding(id.name);
          const refs = binding ? binding.referencePaths : [];
          const outside = refs.filter((ref) => !ref.findParent((p) => p === path));
          found.push({
            name: id.name,
            exported: exported || outside.some((ref) => ref.parentPath.isExportSpecifier()),
            used: outside.some((ref) => {
              const parent = ref.parentPath;
              const isLabel = parent.isMemberExpression() && parent.parentPath.isAssignmentExpression({ left: parent.node });
              return !isLabel && !parent.isExportSpecifier();
            }),
          });
        };
        program.get('body').forEach((statement) => {
          const exported = statement.isExportNamedDeclaration();
          const node = exported ? statement.get('declaration') : statement;
          if (node.isFunctionDeclaration() || node.isClassDeclaration()) consider(node, node.node.id, exported);
          else if (node.isVariableDeclaration()) {
            node.get('declarations').forEach((d) => {
              if (d.get('init').node && isComponentValue(d.get('init'))) consider(d, d.node.id, exported);
            });
          }
        });
        const best = found.find((c) => c.name === 'App') || found.find((c) => c.exported && !c.used) ||
          found.find((c) => !c.used) || found[0];
        return best ? best.name : null;
      }

      return {
        visitor: {
          Program(path) {
            mountsItself = false;
            fallback = pickFallback(path);
            // Markup written on its own, with no component around it
            path.get('body').forEach((statement) => {
              if (!statement.isExpressionStatement()) return;
              const value = statement.get('expression');
              if (value.isJSXElement() || value.isJSXFragment()) {
                value.replaceWith(t.callExpression(t.memberExpression(api('markup'), t.identifier('push')), [value.node]));
              }
            });
          },
          CallExpression(path) {
            const callee = path.node.callee;
            const name = callee.type === 'MemberExpression' ? callee.property.name : callee.name;
            if (name === 'createRoot' || name === 'hydrateRoot' ||
              (name === 'render' && callee.object && callee.object.name === 'ReactDOM')) mountsItself = true;
          },
          ImportDeclaration(path) {
            const { source: from, specifiers, importKind } = path.node;
            const wanted = specifiers.filter((s) => importKind !== 'type' && s.importKind !== 'type');
            if (!wanted.length) return path.remove();
            path.replaceWithMultiple(wanted.map((s) => {
              const name = t.isImportSpecifier(s) ? nameOf(s.imported) : t.isImportDefaultSpecifier(s) ? 'default' : '*';
              const value = t.callExpression(api('load'), [t.stringLiteral(from.value), t.stringLiteral(name)]);
              return t.variableDeclaration('const', [t.variableDeclarator(t.identifier(s.local.name), value)]);
            }));
          },
          ExportDefaultDeclaration(path) {
            const value = path.node.declaration;
            if (t.isDeclaration(value) && value.id) path.replaceWithMultiple([value, setMain(t.identifier(value.id.name))]);
            else path.replaceWith(setMain(t.isDeclaration(value) ? t.toExpression(value) : value));
          },
          ExportNamedDeclaration(path) {
            const { declaration, source: from, specifiers } = path.node;
            if (declaration) return path.replaceWith(declaration);
            const main = !from && specifiers.find((s) => nameOf(s.exported) === 'default');
            if (main) path.replaceWith(setMain(t.identifier(main.local.name)));
            else path.remove();
          },
          ExportAllDeclaration(path) {
            path.remove();
          },
        },
      };
    }

    /* ---- compile ---- */

    function compile() {
      const where = (error) => (error.loc ? error.loc.line * 10000 + error.loc.column : 0);
      let furthest = null;
      // Models often put TypeScript in blocks labelled jsx, so fall back to it when plain JSX won't parse.
      for (const dialect of lang === 'tsx' ? ['typescript'] : [null, 'typescript', 'flow']) {
        const presets = [['react', { runtime: 'classic' }]]; // Babel applies presets last to first
        if (dialect === 'typescript') presets.push(['typescript', { isTSX: true, allExtensions: true, allowDeclareFields: true }]);
        if (dialect === 'flow') presets.push('flow');
        try {
          return Babel.transform(source, {
            filename: dialect === 'typescript' ? 'snippet.tsx' : 'snippet.jsx',
            plugins: [adaptModules],
            presets,
            retainLines: true, // keeps line numbers in errors matching the snippet
          }).code;
        } catch (error) {
          if (!furthest || where(error) > where(furthest)) furthest = error;
        }
      }
      throw furthest;
    }

    let code;
    try {
      code = compile();
    } catch (error) {
      const reason = String(error.message).replace(/^\/?snippet\.[jt]sx: /, '');
      showProblem(SYNTAX_ERROR, reason);
      console.error('Syntax error: ' + reason.split('\n')[0]);
      return;
    }

    /* ---- run ---- */

    // Snippets often use hooks without importing them. These are parameters of an outer
    // function, so a snippet that does declare its own useState or React still works.
    const names = Object.keys(React).filter((name) => /^[A-Za-z]+$/.test(name) && name !== 'version');
    const vcs = { load, main: null, fallback: null, markup: [] };
    let started = false;
    let finished = false;
    window.__vcsRun = (snippet) => {
      started = true;
      try {
        snippet(vcs, React, ReactDOM, ReactDOM.createRoot, ReactDOM.createPortal, ...names.map((name) => React[name]));
        finished = true;
      } catch (error) {
        showCrash(error);
        console.error(error);
      }
    };
    // A script element rather than eval, so previews keep working if Venice ever blocks eval.
    const script = document.createElement('script');
    script.text = `__vcsRun(function(__vcs,React,ReactDOM,createRoot,createPortal,${names.join(',')}){(function(){${code}
;__vcs.fallback=${fallback};})()});
//# sourceURL=snippet.jsx`;
    const onRefused = (event) => {
      if (!started) showProblem(SYNTAX_ERROR, event.message.replace(/^Uncaught SyntaxError: (?:Failed to execute .*?: )?/, ''));
    };
    window.addEventListener('error', onRefused);
    document.body.append(script);
    window.removeEventListener('error', onRefused);
    if (!finished || mounted || mountsItself) return;

    const isComponent = (value) => typeof value === 'function' || Boolean(value && value.$$typeof && !React.isValidElement(value));
    const main = isComponent(vcs.main) || React.isValidElement(vcs.main) ? vcs.main : null;
    let view = null;
    if (!main && fallback !== 'App' && vcs.markup.length) {
      view = React.createElement(React.Fragment, null, ...vcs.markup);
    } else if (React.isValidElement(main)) {
      view = main;
    } else if (main || vcs.fallback) {
      const component = main || vcs.fallback;
      missingProps = typeof component === 'function' && component.length > 0;
      view = React.createElement(component);
    }
    if (view) ReactDOM.createRoot(document.getElementById('root')).render(view);
    else showProblem('Nothing to show', "This snippet ran, but it doesn't contain a component to display.");
  }

  /* -------------------------------------------------- doc builders */

  const CONSOLE_TOOLS = [formatLog, formatCrash, wrapConsole].join('\n');

  // Its own source is stored as a string, so it takes up a single line and the line numbers
  // of an HTML page stay right. With every "<" escaped, nothing in it can end the tag early.
  const CONSOLE_SHIM = (() => {
    const js = `(() => {${CONSOLE_TOOLS}\n${captureConsole}\ncaptureConsole();})();\n//# sourceURL=venice-sandbox.js`;
    const text = JSON.stringify(js).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return `<script>{const s=document.createElement('script');s.text=${text};document.documentElement.append(s);s.remove()}<\/script>`;
  })();

  // Snippets go in as inert text, which keeps them readable in saved files. Only the two
  // sequences that could upset a script tag are escaped, and readSource() undoes that.
  function sourceTag(code) {
    return `<script type="text/plain" id="__vcs_source">\n${code.replace(/<(?=\/script|!--)/gi, '<\\')}\n<\/script>`;
  }

  function frameDoc(head, body, withShim) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${withShim ? CONSOLE_SHIM : ''}${head}</head><body>${body}</body></html>`;
  }

  function injectIntoHead(html, extra) {
    if (!extra) return html;
    if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + extra);
    if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${extra}</head>`);
    if (/<!doctype[^>]*>/i.test(html)) return html.replace(/<!doctype[^>]*>/i, (m) => `${m}<head>${extra}</head>`);
    return frameDoc(extra, html, false);
  }

  function rewriteNodeCliImports(code) {
    return code
      .replace(
        /^[ \t]*import\s+([A-Za-z_$][\w$]*)\s*,\s*\{([^}]+)\}\s+from\s+['"]((?:node:)?readline(?:\/promises)?)['"];?[ \t]*$/gm,
        (_, defName, spec, mod) => {
          const mapped = spec.replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)\b/g, '$1: $2');
          return `const ${defName} = require('${mod}'); const {${mapped}} = ${defName};`;
        }
      )
      .replace(
        /^[ \t]*import\s+(?:\*\s+as\s+)?([A-Za-z_$][\w$]*)\s+from\s+['"]((?:node:)?readline(?:\/promises)?)['"];?[ \t]*$/gm,
        (_, name, mod) => `const ${name} = require('${mod}');`
      )
      .replace(
        /^[ \t]*import\s+\{([^}]+)\}\s+from\s+['"]((?:node:)?readline(?:\/promises)?)['"];?[ \t]*$/gm,
        (_, spec, mod) => {
          const mapped = spec.replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)\b/g, '$1: $2');
          return `const {${mapped}} = require('${mod}');`;
        }
      );
  }

  function buildNodeCliDoc(code, withShim) {
    const readyPing = withShim
      ? "try { parent.postMessage({ __vcs: 1, type: 'ready', level: 'info', args: [] }, '*'); } catch (e) {}"
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: #0b0e14; color: #e2e8f0; }
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  #__vcs_term {
    flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 12px;
    font-size: 13px; line-height: 1.45; white-space: pre-wrap; word-break: break-word;
  }
  #__vcs_form {
    flex: 0 0 auto; display: flex; gap: 6px; padding: 8px;
    background: #141821; border-top: 1px solid #262c3d;
  }
  #__vcs_in {
    flex: 1 1 auto; min-width: 0; padding: 8px 10px;
    background: #0b0e14; color: #7dd3fc; border: 1px solid #313849; border-radius: 6px;
    font: 13px/1.3 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; outline: none;
  }
  #__vcs_in:focus { border-color: #7c5cff; }
  #__vcs_in:disabled { opacity: 0.5; }
  #__vcs_send {
    flex: 0 0 auto; padding: 8px 14px; border: 1px solid #6b4ce6; border-radius: 6px;
    background: #6b4ce6; color: #fff; font-weight: 600; font-size: 13px; cursor: pointer;
  }
  #__vcs_send:disabled { opacity: 0.45; cursor: default; }
  @media (max-width: 768px) {
    #__vcs_term { font-size: 12px; padding: 10px; }
    #__vcs_in { font-size: 16px; }
  }
</style>
</head>
<body>
<div id="__vcs_term" role="log" aria-live="polite"></div>
<form id="__vcs_form">
  <input id="__vcs_in" type="text" placeholder="Type input and press Enter..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send">
  <button id="__vcs_send" type="submit">Send</button>
</form>
<script>
(function () {
  ${readyPing}
  var term = document.getElementById('__vcs_term');
  var form = document.getElementById('__vcs_form');
  var input = document.getElementById('__vcs_in');
  var sendBtn = document.getElementById('__vcs_send');

  var FG = {
    30: '#475569', 31: '#f87171', 32: '#4ade80', 33: '#facc15',
    34: '#60a5fa', 35: '#c084fc', 36: '#22d3ee', 37: '#e2e8f0',
    90: '#94a3b8', 91: '#fca5a5', 92: '#86efac', 93: '#fde047',
    94: '#93c5fd', 95: '#d8b4fe', 96: '#67e8f9', 97: '#ffffff'
  };
  var BG = {
    40: '#0f172a', 41: '#7f1d1d', 42: '#14532d', 43: '#713f12',
    44: '#1e3a8a', 45: '#581c87', 46: '#164e63', 47: '#cbd5e1',
    100: '#334155', 101: '#991b1b', 102: '#166534', 103: '#854d0e',
    104: '#1d4ed8', 105: '#6b21a8', 106: '#155e75', 107: '#f1f5f9'
  };
  var curStyle = { fg: '', bg: '', bold: false, dim: false, italic: false, underline: false };
  var ansiRe = /\\x1b\\[([0-9;]*)([A-Za-z])|\\x1b\\][^\\x07\\x1b]*(?:\\x07|\\x1b\\\\)|\\x1bc/g;

  // Output is drawn in batches, so a program that prints a lot can't freeze the page.
  var MAX_PIECES = 2000;
  var waiting = document.createDocumentFragment();
  var drawTimer = 0;
  function draw() {
    drawTimer = 0;
    term.appendChild(waiting);
    while (term.childNodes.length > MAX_PIECES) term.removeChild(term.firstChild);
    term.scrollTop = term.scrollHeight;
  }

  function clearScreen() {
    waiting = document.createDocumentFragment();
    term.textContent = '';
  }

  function applySgr(params) {
    var parts = params ? params.split(';') : ['0'];
    for (var i = 0; i < parts.length; i++) {
      var n = parseInt(parts[i], 10);
      if (isNaN(n) || n === 0) {
        curStyle = { fg: '', bg: '', bold: false, dim: false, italic: false, underline: false };
      } else if (n === 1) curStyle.bold = true;
      else if (n === 2) curStyle.dim = true;
      else if (n === 3) curStyle.italic = true;
      else if (n === 4) curStyle.underline = true;
      else if (n === 22) { curStyle.bold = false; curStyle.dim = false; }
      else if (n === 23) curStyle.italic = false;
      else if (n === 24) curStyle.underline = false;
      else if (n === 39) curStyle.fg = '';
      else if (n === 49) curStyle.bg = '';
      else if (FG[n]) curStyle.fg = FG[n];
      else if (BG[n]) curStyle.bg = BG[n];
    }
  }

  function appendSpan(text, overrideColor) {
    if (!text) return;
    if (waiting.childNodes.length > MAX_PIECES) waiting.removeChild(waiting.firstChild);
    var sp = document.createElement('span');
    var fg = overrideColor || curStyle.fg;
    if (fg) sp.style.color = fg;
    if (!overrideColor && curStyle.bg) sp.style.backgroundColor = curStyle.bg;
    if (!overrideColor && curStyle.bold) sp.style.fontWeight = '700';
    if (!overrideColor && curStyle.dim) sp.style.opacity = '0.68';
    if (!overrideColor && curStyle.italic) sp.style.fontStyle = 'italic';
    if (!overrideColor && curStyle.underline) sp.style.textDecoration = 'underline';
    sp.textContent = text;
    waiting.appendChild(sp);
    if (!drawTimer) drawTimer = setTimeout(draw, 30);
  }

  function writeOut(raw, overrideColor) {
    var s = String(raw == null ? '' : raw).replace(/\\r\\n/g, '\\n').replace(/\\r/g, '');
    if (overrideColor) {
      appendSpan(s, overrideColor);
      return;
    }
    ansiRe.lastIndex = 0;
    var last = 0;
    var m;
    while ((m = ansiRe.exec(s)) !== null) {
      if (m.index > last) appendSpan(s.slice(last, m.index), '');
      if (m[0] === '\\x1bc') {
        clearScreen();
      } else if (m[2] === 'm') {
        applySgr(m[1]);
      } else if (m[2] === 'J' && (m[1] === '2' || m[1] === '3')) {
        clearScreen();
      }
      last = ansiRe.lastIndex;
    }
    if (last < s.length) appendSpan(s.slice(last), '');
  }

  ${CONSOLE_TOOLS}

  function makeEmitter() {
    var map = {};
    var em = {
      on: function (ev, fn) {
        if (!map[ev]) map[ev] = [];
        map[ev].push(fn);
        return em;
      },
      once: function (ev, fn) {
        function w() { em.off(ev, w); fn.apply(this, arguments); }
        w._orig = fn;
        return em.on(ev, w);
      },
      off: function (ev, fn) {
        var list = map[ev];
        if (!list) return em;
        map[ev] = list.filter(function (f) { return f !== fn && f._orig !== fn; });
        return em;
      },
      removeAllListeners: function (ev) {
        if (ev == null) map = {};
        else delete map[ev];
        return em;
      },
      listenerCount: function (ev) {
        return map[ev] ? map[ev].length : 0;
      },
      emit: function (ev) {
        var list = map[ev];
        if (!list || !list.length) return false;
        var args = Array.prototype.slice.call(arguments, 1);
        list.slice().forEach(function (fn) { fn.apply(em, args); });
        return true;
      }
    };
    em.addListener = em.on;
    em.removeListener = em.off;
    return em;
  }

  var closed = false;
  var exited = false;
  var rawWarned = false;
  var activeRl = null;
  var questionQueue = [];
  var asyncWaiters = [];
  var asyncBuffer = [];
  var hasAsyncIter = false;

  function disableInput() {
    input.disabled = true;
    sendBtn.disabled = true;
  }

  function showNextPrompt() {
    if (closed || exited) return;
    if (questionQueue.length > 0 && !questionQueue[0].shown) {
      questionQueue[0].shown = true;
      writeOut(questionQueue[0].query);
    }
  }

  var stdin = makeEmitter();
  stdin.isTTY = true;
  stdin.setEncoding = function () { return stdin; };
  stdin.resume = function () { return stdin; };
  stdin.pause = function () { return stdin; };
  stdin.setRawMode = function (flag) {
    if (flag && !rawWarned) {
      rawWarned = true;
      writeOut('[Note: raw keypress mode requested - type a key and press Enter/Send]\\n', '#8c95ab');
    }
    return stdin;
  };

  var stdout = makeEmitter();
  stdout.isTTY = true;
  stdout.columns = 80;
  stdout.rows = 24;
  stdout.write = function (chunk, enc, cb) {
    if (typeof enc === 'function') cb = enc;
    writeOut(chunk);
    if (typeof cb === 'function') cb();
    return true;
  };
  stdout.clearLine = function (dir, cb) { if (typeof cb === 'function') cb(); return true; };
  stdout.cursorTo = function (x, y, cb) { if (typeof y === 'function') cb = y; if (typeof cb === 'function') cb(); return true; };
  stdout.moveCursor = function (dx, dy, cb) { if (typeof cb === 'function') cb(); return true; };
  stdout.clearScreenDown = function (cb) { if (typeof cb === 'function') cb(); return true; };

  var stderr = makeEmitter();
  stderr.isTTY = true;
  stderr.write = function (chunk, enc, cb) {
    if (typeof enc === 'function') cb = enc;
    writeOut(chunk, '#ff9d9d');
    if (typeof cb === 'function') cb();
    return true;
  };

  var proc = makeEmitter();
  proc.stdin = stdin;
  proc.stdout = stdout;
  proc.stderr = stderr;
  proc.argv = ['node', 'script.js'];
  proc.env = {};
  proc.cwd = function () { return '/'; };
  proc.platform = 'browser';
  proc.version = 'v20.0.0';
  proc.versions = { node: '20.0.0' };
  proc.nextTick = function (fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    Promise.resolve().then(function () { fn.apply(null, args); });
  };
  proc.exit = function (code) {
    if (exited) return;
    exited = true;
    var c = code == null ? 0 : code;
    proc.emit('exit', c);
    writeOut('\\n[Process exited with code ' + c + ' - tap reload to restart]\\n', '#8c95ab');
    disableInput();
    var err = new Error('__VCS_EXIT__');
    err.__vcsExit = true;
    throw err;
  };

  function makeRl(opts, isPromiseApi) {
    var rl = makeEmitter();
    var promptStr = opts && typeof opts.prompt === 'string' ? opts.prompt : '> ';
    activeRl = rl;
    closed = false;
    input.disabled = false;
    sendBtn.disabled = false;

    rl.setPrompt = function (p) { promptStr = p == null ? '' : String(p); };
    rl.getPrompt = function () { return promptStr; };
    rl.prompt = function () {
      if (!closed && !exited) writeOut(promptStr);
    };
    rl.write = function (data) {
      if (data != null) writeOut(data);
    };
    rl.pause = function () { return rl; };
    rl.resume = function () { return rl; };
    rl.close = function () {
      if (closed) return;
      closed = true;
      questionQueue.forEach(function (item) {
        if (item.cleanup) item.cleanup();
      });
      questionQueue.length = 0;
      while (asyncWaiters.length) {
        asyncWaiters.shift()({ value: undefined, done: true });
      }
      disableInput();
      if (!exited) {
        writeOut('\\n[Closed - tap reload to restart]\\n', '#8c95ab');
      }
      rl.emit('close');
    };
    rl.question = function (query, qOpts, cb) {
      if (typeof qOpts === 'function') { cb = qOpts; qOpts = null; }
      var qText = query == null ? '' : String(query);
      if (closed || exited) {
        if (isPromiseApi) {
          var ce = new Error('readline was closed');
          ce.name = 'AbortError';
          return Promise.reject(ce);
        }
        return;
      }
      var signal = qOpts && qOpts.signal;
      if (signal && signal.aborted) {
        if (isPromiseApi) {
          var ae = new Error('The operation was aborted');
          ae.name = 'AbortError';
          return Promise.reject(ae);
        }
        return;
      }
      var item = { query: qText, cb: cb, resolve: null, reject: null, shown: false, cleanup: null };
      if (signal && typeof signal.addEventListener === 'function') {
        var onAbort = function () {
          var idx = questionQueue.indexOf(item);
          if (idx >= 0) questionQueue.splice(idx, 1);
          if (item.reject) {
            var err = new Error('The operation was aborted');
            err.name = 'AbortError';
            item.reject(err);
          }
          showNextPrompt();
        };
        signal.addEventListener('abort', onAbort, { once: true });
        item.cleanup = function () {
          try { signal.removeEventListener('abort', onAbort); } catch (e) {}
        };
      }
      if (isPromiseApi) {
        var p = new Promise(function (resolve, reject) {
          item.resolve = resolve;
          item.reject = reject;
        });
        questionQueue.push(item);
        showNextPrompt();
        return p;
      }
      questionQueue.push(item);
      showNextPrompt();
    };
    if (typeof Symbol !== 'undefined' && Symbol.asyncIterator) {
      rl[Symbol.asyncIterator] = function () {
        hasAsyncIter = true;
        return {
          next: function () {
            if (asyncBuffer.length) return Promise.resolve({ value: asyncBuffer.shift(), done: false });
            if (closed || exited) return Promise.resolve({ value: undefined, done: true });
            return new Promise(function (resolve) { asyncWaiters.push(resolve); });
          }
        };
      };
    }
    return rl;
  }

  var readlineMod = {
    createInterface: function (opts) { return makeRl(opts, false); },
    emitKeypressEvents: function () {},
    clearLine: stdout.clearLine,
    cursorTo: stdout.cursorTo,
    moveCursor: stdout.moveCursor,
    clearScreenDown: stdout.clearScreenDown,
    promises: {
      createInterface: function (opts) { return makeRl(opts, true); }
    }
  };

  function req(name) {
    if (name === 'readline' || name === 'node:readline') return readlineMod;
    if (name === 'readline/promises' || name === 'node:readline/promises') return readlineMod.promises;
    throw new Error('Module not available in browser terminal: ' + name);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (closed || exited) return;
    var line = input.value;
    input.value = '';
    writeOut(line + '\\n', '#7dd3fc');
    try {
      if (questionQueue.length > 0) {
        var item = questionQueue.shift();
        if (item.cleanup) item.cleanup();
        if (item.resolve) item.resolve(line);
        else if (typeof item.cb === 'function') item.cb(line);
        showNextPrompt();
      } else {
        if (activeRl) activeRl.emit('line', line);
        stdin.emit('data', line + '\\n');
        if (stdin.listenerCount('keypress') > 0) {
          var ch = line.length ? line[0] : '\\r';
          stdin.emit('keypress', ch, { name: line || 'return', sequence: ch });
        }
        if (hasAsyncIter) {
          if (asyncWaiters.length) asyncWaiters.shift()({ value: line, done: false });
          else asyncBuffer.push(line);
        }
      }
    } catch (err) {
      if (!(err && err.__vcsExit)) writeOut(formatLog([err]) + '\\n', '#ff9d9d');
    }
    if (!closed && !exited) input.focus();
  });

  wrapConsole(function (level, text) {
    if (level === 'clear') clearScreen();
    else writeOut(text + '\\n', { error: '#ff9d9d', warn: '#ffd68a', info: '#93c5fd' }[level]);
  });
  var printError = console.error;
  console.error = function (e) {
    if (!(arguments.length === 1 && e && e.__vcsExit)) printError.apply(null, arguments);
  };

  window.addEventListener('error', function (e) {
    if (e.error && e.error.__vcsExit) { e.preventDefault(); return; }
    writeOut(formatCrash(e) + '\\n', '#ff9d9d');
  });
  window.addEventListener('unhandledrejection', function (e) {
    if (e.reason && e.reason.__vcsExit) { e.preventDefault(); return; }
    writeOut('Unhandled rejection: ' + formatLog([e.reason]) + '\\n', '#ff9d9d');
  });

  var mod = { exports: {} };
  req.main = mod;

  window.__vcsRun = function (userFn) {
    Promise.resolve()
      .then(function () { return userFn(mod.exports, req, mod, 'script.js', '/', proc); })
      .catch(function (err) {
        if (err && err.__vcsExit) return;
        writeOut(formatLog([err]) + '\\n', '#ff9d9d');
      });
  };
})();
//# sourceURL=venice-sandbox.js
<\/script>
${sourceTag(rewriteNodeCliImports(code))}
<script>
${readSource}
${runSnippet}
runSnippet('__vcsRun(async function (exports, require, module, __filename, __dirname, process) {', '});');
//# sourceURL=venice-sandbox.js
<\/script>
</body>
</html>`;
  }

  function buildDoc(block, withShim) {
    const { code, kind } = block;
    if (!kind) return null;

    if (kind === 'html') {
      const tw = looksTailwind(code) && !/cdn\.tailwindcss\.com/i.test(code) ? TAILWIND_CDN : '';
      const isFull = /<html[\s>]/i.test(code) || /<!doctype\s+html/i.test(code);
      if (isFull) return injectIntoHead(code, `${withShim ? CONSOLE_SHIM : ''}${tw}`);
      return frameDoc(
        `${tw}<style>html,body{margin:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}</style>`,
        code,
        withShim
      );
    }

    if (kind === 'svg') {
      return frameDoc(
        '<style>html,body{margin:0;height:100%}body{display:grid;place-items:center;background:#fff}svg{max-width:100%;max-height:100%}</style>',
        code,
        withShim
      );
    }

    if (kind === 'css') {
      return frameDoc(`<style>\n${code}\n</style>`, CSS_DEMO, withShim);
    }

    if (kind === 'jsx') {
      const tw = looksTailwind(code) ? TAILWIND_CDN : '';
      const lang = block.lang === 'ts' ? 'tsx' : block.lang;
      return frameDoc(
        `${REACT_CDN}${tw}<style>html,body{margin:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}</style>`,
        `<div id="root"></div>${sourceTag(code)}\n<script>\n(${reactRunner})((${readSource})(), ${JSON.stringify(lang)});\n//# sourceURL=venice-sandbox.js\n<\/script>`,
        withShim
      );
    }

    if (kind === 'js') {
      const targetId = /#root|['"]root['"]/.test(code) ? 'root' : 'app';
      return frameDoc(
        '<style>html,body{margin:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}</style>',
        `<div id="${targetId}"></div>${sourceTag(code)}\n<script>\n${readSource}\n${runSnippet}\nrunSnippet('', '');\n//# sourceURL=venice-sandbox.js\n<\/script>`,
        withShim
      );
    }

    if (kind === 'js-console') {
      // This page needs the console code even in a saved file: the output is all it shows.
      return frameDoc(
        '<style>html,body{margin:0;background:#0d0f15;color:#d6dcf0}pre{margin:0;padding:14px;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}</style>',
        `<pre id="__vc_out"></pre>${sourceTag(code)}\n<script>\n(${consolePage})();\n${readSource}\n${runSnippet}\nrunSnippet('__vcsRun(async function () {', '});');\n//# sourceURL=venice-sandbox.js\n<\/script>`,
        true
      );
    }

    if (kind === 'node-cli') {
      return buildNodeCliDoc(code, withShim);
    }

    return null;
  }

  /* -------------------------------------------------- UI (Shadow DOM) */

  const host = document.createElement('div');
  host.id = 'venice-sandbox-host';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  [hidden] { display: none !important; }
  #launcher {
    position: fixed; right: 16px; bottom: 116px; z-index: 2147483000;
    padding: 9px 14px; border-radius: 99px; border: 1px solid #3a3f56;
    background: linear-gradient(180deg, #8a6bff, #6b4ce6); color: #fff;
    font-size: 13px; font-weight: 600; cursor: pointer;
    box-shadow: 0 8px 24px rgba(0,0,0,.35);
  }
  #launcher:hover { filter: brightness(1.08); }
  #panel {
    position: fixed; right: 16px; bottom: 164px; z-index: 2147483000;
    width: min(56vw, 760px); height: min(calc(100dvh - 180px), 720px);
    min-width: 300px; min-height: 200px; resize: both;
    display: flex; flex-direction: column; overflow: hidden;
    border-radius: 12px; border: 1px solid #2a3040;
    background: #0d0f15; color: #e9ecf4; font-size: 13px;
    box-shadow: 0 24px 70px rgba(0,0,0,.6);
  }
  #launcher.panel-open.panel-full { display: none; }
  @media (max-width: 768px) {
    #launcher { bottom: 172px; }
    #launcher.panel-open { display: none; }
    #panel { inset: 10px 8px 164px 8px; width: auto; height: auto; min-width: 0; min-height: 0; resize: none; }
  }
  /* !important because dragging the corner sets a size on the element itself */
  #panel.full { inset: 0; width: auto !important; height: auto !important; border: 0; border-radius: 0; resize: none; }
  .bar {
    display: flex; align-items: center; gap: 6px; padding: 7px 10px;
    background: #14171f; border-bottom: 1px solid #222736; flex: 0 0 auto; flex-wrap: wrap;
  }
  select {
    flex: 1 1 130px; min-width: 100px; max-width: 260px;
    background: #1d212e; border: 1px solid #313849; border-radius: 6px;
    color: #e9ecf4; padding: 4px 8px; font-size: 12px;
  }
  .tabs { display: flex; padding: 2px; border-radius: 6px; background: #1d212e; border: 1px solid #222736; }
  .tab {
    border: none; background: transparent; color: #8c95ab;
    padding: 4px 9px; border-radius: 4px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .tab.active { background: #2a3040; color: #fff; }
  .btn {
    border: 1px solid #313849; background: #1d212e; color: #d6dcf0;
    border-radius: 5px; padding: 4px 8px; font-size: 11.5px; cursor: pointer; white-space: nowrap;
  }
  .btn:hover { background: #2a3040; color: #fff; }
  #btn-close { margin-left: auto; }
  .notice {
    padding: 7px 10px; background: #2b2110; border-bottom: 1px solid #574218;
    color: #ffd68a; font-size: 12px; line-height: 1.4; flex: 0 0 auto;
  }
  .body { position: relative; flex: 1 1 auto; min-height: 0; background: #fff; }
  iframe { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
  pre {
    position: absolute; inset: 0; margin: 0; padding: 12px; overflow: auto;
    background: #0d0f15; color: #d6dcf0; white-space: pre;
    font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .empty {
    position: absolute; inset: 0; display: grid; place-items: center; text-align: center;
    padding: 20px; background: #12151f; color: #8c95ab; font-size: 13px;
  }
  .console {
    flex: 0 0 auto; max-height: 28%; overflow: auto; padding: 5px 10px;
    white-space: pre-wrap; overflow-wrap: anywhere;
    background: #0a0c11; border-top: 1px solid #222736;
    font: 11.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .c-error { color: #ff9d9d; }
  .c-warn { color: #ffd68a; }
  .c-log, .c-info { color: #aab2c5; }
</style>
<button id="launcher" title="Toggle Venice Sandbox">◈ Sandbox</button>
<div id="panel" hidden>
  <div class="bar">
    <select id="select" aria-label="Code block"></select>
    <div class="tabs">
      <button class="tab active" id="tab-preview">Preview</button>
      <button class="tab" id="tab-code">Code</button>
    </div>
    <button class="btn" id="btn-reload" title="Reload / restart preview">⟳</button>
    <button class="btn" id="btn-copy" title="Copy raw source">Copy</button>
    <button class="btn" id="btn-save" title="Download file">Save .html</button>
    <button class="btn" id="btn-full">Full screen</button>
    <button class="btn" id="btn-close" title="Close">✕</button>
  </div>
  <div class="notice" id="notice" hidden></div>
  <div class="body">
    <iframe id="frame" sandbox="allow-scripts allow-modals allow-forms allow-downloads allow-popups" hidden></iframe>
    <pre id="code" hidden></pre>
    <div class="empty" id="empty">No code blocks found on this page yet.</div>
  </div>
  <div class="console" id="console" hidden></div>
</div>`;

  const elLauncher = shadow.getElementById('launcher');
  const elPanel = shadow.getElementById('panel');
  const elSelect = shadow.getElementById('select');
  const elTabPreview = shadow.getElementById('tab-preview');
  const elTabCode = shadow.getElementById('tab-code');
  const elReload = shadow.getElementById('btn-reload');
  const elCopy = shadow.getElementById('btn-copy');
  const elSave = shadow.getElementById('btn-save');
  const elFull = shadow.getElementById('btn-full');
  const elClose = shadow.getElementById('btn-close');
  const FULL_KEY = 'venice-sandbox-full';
  const elNotice = shadow.getElementById('notice');
  let elFrame = shadow.getElementById('frame');
  const elCode = shadow.getElementById('code');
  const elEmpty = shadow.getElementById('empty');
  const elConsole = shadow.getElementById('console');

  let blocks = [];
  let activeIndex = -1;
  let loadedIndex = -1;
  let loadedCode = '';
  let lastSelectSig = '';
  let view = 'preview';
  let readyTimer = null;
  let shimReady = false;
  let scanTimer = null;

  function showNotice(msg) {
    elNotice.textContent = msg || '';
    elNotice.hidden = !msg;
  }

  function clearConsole() {
    elConsole.innerHTML = '';
    elConsole.hidden = true;
  }

  const LEVELS = ['log', 'info', 'warn', 'error'];
  const MAX_ROWS = 500;

  function showLines(lines, skipped) {
    const batch = document.createDocumentFragment();
    const addRow = (level, text) => {
      const row = document.createElement('div');
      row.className = `c-${level}`;
      row.textContent = level === 'warn' || level === 'error' ? `${level}: ${text}` : text;
      batch.append(row);
    };
    if (skipped) addRow('info', `… ${skipped.toLocaleString()} earlier lines skipped`);
    for (const [level, text] of lines) {
      if (level === 'clear') {
        clearConsole();
        batch.replaceChildren();
      } else addRow(LEVELS.includes(level) ? level : 'log', String(text));
    }
    elConsole.append(batch);
    while (elConsole.childElementCount > MAX_ROWS) elConsole.firstChild.remove();
    elConsole.hidden = !elConsole.childElementCount;
    elConsole.scrollTop = elConsole.scrollHeight;
  }

  window.addEventListener('message', (event) => {
    if (event.source !== elFrame.contentWindow) return;
    const d = event.data;
    if (!d || d.__vcs !== 1) return;
    if (d.type === 'ready') {
      shimReady = true;
      clearTimeout(readyTimer);
      showNotice('');
      return;
    }
    if (d.type === 'console' && Array.isArray(d.lines)) {
      showLines(d.lines.filter(Array.isArray).slice(-1000), Number(d.skipped) || 0);
    }
  });

  function scanBlocks() {
    const pres = Array.from(document.querySelectorAll('pre'));
    const found = [];
    for (const pre of pres) {
      const codeEl = pre.querySelector('code') || pre;
      const code = (codeEl.textContent || '').replace(/\r\n/g, '\n');
      if (code.trim().length < 10) continue;
      const lang = detectLang(codeEl, pre, code);
      const kind = previewKindFor(lang, code);
      found.push({
        lang,
        kind,
        whole: looksWhole(code, kind),
        code,
        title: titleFor(code, lang),
        lines: code.split('\n').length,
      });
    }
    blocks = found;
    const count = found.filter((b) => b.whole).length || found.length;
    elLauncher.textContent = count ? `◈ Sandbox (${count})` : '◈ Sandbox';
    refreshSelect();
    placeLauncher();
  }

  // What to open first: the newest whole program. Styles alone only if there's nothing better.
  function newestIndex() {
    const last = (test) => blocks.reduce((found, block, i) => (test(block) ? i : found), -1);
    const program = last((b) => b.whole && b.kind !== 'css');
    if (program >= 0) return program;
    const any = last((b) => b.whole);
    return any >= 0 ? any : blocks.length - 1;
  }

  function refreshSelect() {
    if (blocks.length === 0) {
      lastSelectSig = '';
      elSelect.innerHTML = '';
      activeIndex = -1;
      elSelect.disabled = true;
      return;
    }
    const sig = blocks.map((b) => `${b.lang}|${b.title}|${b.lines}|${b.whole}`).join(';;');
    if (sig !== lastSelectSig) {
      lastSelectSig = sig;
      const options = blocks.map((b, i) => new Option(`${i + 1}. [${b.lang}] ${b.title} (${b.lines}L)`, String(i)));
      const whole = options.filter((_, i) => blocks[i].whole);
      const pieces = options.filter((_, i) => !blocks[i].whole);
      if (whole.length && pieces.length) {
        // Newest first, so the latest reply is at the top
        elSelect.replaceChildren(...[['Ready to run', whole], ['Pieces and other code', pieces]].map(([label, list]) => {
          const group = document.createElement('optgroup');
          group.label = label;
          group.append(...list.reverse());
          return group;
        }));
      } else elSelect.replaceChildren(...options);
      elSelect.disabled = false;
      if (activeIndex < 0 || activeIndex >= blocks.length) activeIndex = newestIndex();
    }
    elSelect.value = String(activeIndex);
  }

  // Every run gets a new frame. Removing the old one stops whatever was still running in it.
  function replaceFrame(doc) {
    const next = elFrame.cloneNode(false);
    if (doc) next.srcdoc = doc;
    else next.removeAttribute('srcdoc');
    elFrame.replaceWith(next);
    elFrame = next;
    if (!doc) loadedIndex = -1;
  }

  function renderActive(forceReload) {
    const block = blocks[activeIndex];
    if (!block) {
      elEmpty.hidden = false;
      elFrame.hidden = true;
      elCode.hidden = true;
      showNotice('');
      clearConsole();
      elSave.textContent = 'Save';
      return;
    }

    elEmpty.hidden = true;
    const canPreview = Boolean(block.kind);
    elSave.textContent = canPreview ? 'Save .html' : `Save .${EXT_MAP[block.lang] || 'txt'}`;
    elTabPreview.classList.toggle('active', view === 'preview');
    elTabCode.classList.toggle('active', view === 'code');

    if (view === 'preview' && canPreview) {
      elCode.hidden = true;
      elFrame.hidden = false;
      const needsLoad = forceReload || loadedIndex !== activeIndex || loadedCode !== block.code;
      if (needsLoad) {
        loadedIndex = activeIndex;
        loadedCode = block.code;
        clearConsole();
        showNotice('');
        shimReady = false;
        clearTimeout(readyTimer);
        const doc = buildDoc(block, true);
        try {
          replaceFrame(doc);
          readyTimer = setTimeout(() => {
            if (!shimReady) {
              showNotice('Preview script did not respond (Venice CSP may block inline scripts). Use "Save .html" to open it locally with no restrictions.');
            }
          }, 1200);
        } catch (err) {
          showNotice(`Iframe blocked (${err.message}). Use "Save .html" to open it locally.`);
        }
      }
    } else {
      clearTimeout(readyTimer);
      if (loadedIndex >= 0 && loadedIndex !== activeIndex) replaceFrame('');
      elFrame.hidden = true;
      elCode.hidden = false;
      elCode.textContent = block.code;
      showNotice(canPreview ? '' : unpreviewableReason(block.lang, block.code));
    }
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanBlocks();
      if (!elPanel.hidden && view === 'code') renderActive(false);
    }, 350);
  }

  function setOpen(open) {
    elPanel.hidden = !open;
    elLauncher.classList.toggle('panel-open', open);
    if (open) {
      scanBlocks();
      if (blocks.length) activeIndex = newestIndex();
      refreshSelect();
      renderActive(true);
    } else {
      clearTimeout(readyTimer);
      replaceFrame('');
    }
  }

  elLauncher.addEventListener('click', () => setOpen(elPanel.hidden));
  elClose.addEventListener('click', () => setOpen(false));

  function setFull(full) {
    elPanel.classList.toggle('full', full);
    elLauncher.classList.toggle('panel-full', full);
    elFull.textContent = full ? 'Exit full screen' : 'Full screen';
    try { localStorage.setItem(FULL_KEY, full ? '1' : ''); } catch { /* it just won't be remembered */ }
  }

  elFull.addEventListener('click', () => setFull(!elPanel.classList.contains('full')));
  try { if (localStorage.getItem(FULL_KEY)) setFull(true); } catch { /* start in the normal size */ }

  // On a phone the button would sit on Venice's message box, so keep it just above. The
  // stylesheet has a fallback for when the box can't be found.
  let messageBox = null;
  const messageBoxSize = new ResizeObserver(() => placeLauncher());

  function placeLauncher() {
    let bottom = '';
    if (window.matchMedia('(max-width: 768px)').matches) {
      const boxes = Array.from(document.querySelectorAll('textarea, [contenteditable="true"]')).filter((box) => box.offsetHeight);
      const box = boxes[boxes.length - 1] || null;
      if (box !== messageBox) {
        messageBoxSize.disconnect();
        messageBox = box;
        if (box) messageBoxSize.observe(box);
      }
      const top = box ? box.getBoundingClientRect().top : 0;
      if (top > window.innerHeight / 2 && top < window.innerHeight) bottom = `${Math.round(window.innerHeight - top + 28)}px`;
    }
    elLauncher.style.bottom = bottom;
  }
  window.addEventListener('resize', placeLauncher);

  elSelect.addEventListener('change', () => {
    activeIndex = Number(elSelect.value);
    renderActive(true);
  });

  elTabPreview.addEventListener('click', () => {
    view = 'preview';
    renderActive(false);
  });

  elTabCode.addEventListener('click', () => {
    view = 'code';
    renderActive(false);
  });

  elReload.addEventListener('click', () => {
    scanBlocks();
    renderActive(true);
  });

  elCopy.addEventListener('click', async () => {
    const block = blocks[activeIndex];
    if (!block) return;
    try {
      await navigator.clipboard.writeText(block.code);
      elCopy.textContent = 'Copied';
      setTimeout(() => { elCopy.textContent = 'Copy'; }, 1200);
    } catch {
      showNotice('Clipboard access was blocked by the browser.');
    }
  });

  elSave.addEventListener('click', () => {
    const block = blocks[activeIndex];
    if (!block) return;
    const isHtmlOut = Boolean(block.kind);
    const content = isHtmlOut ? buildDoc(block, false) : block.code;
    const ext = isHtmlOut ? 'html' : (EXT_MAP[block.lang] || 'txt');
    const mime = isHtmlOut ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `venice-artifact-${activeIndex + 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });

  function mount() {
    document.body.appendChild(host);
    scanBlocks();
    const obs = new MutationObserver(scheduleScan);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
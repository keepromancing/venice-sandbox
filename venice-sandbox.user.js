// ==UserScript==
// @name         Venice Live Code Sandbox
// @namespace    local.venice.sandbox
// @version      1.2.0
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
    '<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"><\/script>' +
    '<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"><\/script>' +
    '<script src="https://unpkg.com/@babel/standalone@7/babel.min.js"><\/script>';

  const TAILWIND_CDN = '<script src="https://cdn.tailwindcss.com"><\/script>';

  const CONSOLE_SHIM = `<script>
(function () {
  function ser(a) {
    try {
      if (a instanceof Error) return a.stack || (a.name + ': ' + a.message);
      if (typeof a === 'string') return a;
      if (typeof a === 'undefined') return 'undefined';
      if (typeof a === 'function') return '[Function ' + (a.name || 'anonymous') + ']';
      if (typeof a === 'symbol') return a.toString();
      if (a === null) return 'null';
      if (typeof a === 'object') {
        var seen = [];
        return JSON.stringify(a, function (k, v) {
          if (typeof v === 'object' && v !== null) {
            if (seen.indexOf(v) >= 0) return '[Circular]';
            seen.push(v);
          }
          if (typeof v === 'function') return '[Function]';
          if (typeof v === 'bigint') return v.toString() + 'n';
          return v;
        });
      }
      return String(a);
    } catch (e) { return String(a); }
  }
  function send(type, level, args) {
    try { parent.postMessage({ __vcs: 1, type: type, level: level, args: args }, '*'); } catch (e) {}
  }
  function makeMemStorage() {
    var mem = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; },
      clear: function () { mem = {}; },
      key: function (i) { return Object.keys(mem)[i] || null; },
      get length() { return Object.keys(mem).length; }
    };
  }
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    try {
      window[name].setItem('__vcs_t', '1');
      window[name].removeItem('__vcs_t');
    } catch (e) {
      try { Object.defineProperty(window, name, { value: makeMemStorage() }); } catch (e2) {}
    }
  });
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
    var orig = console[level] ? console[level].bind(console) : function () {};
    console[level] = function () {
      send('console', level === 'debug' ? 'log' : level, Array.prototype.map.call(arguments, ser));
      try { orig.apply(null, arguments); } catch (e) {}
    };
  });
  window.addEventListener('error', function (e) {
    send('console', 'error', [(e.message || 'Script error') + (e.lineno ? ' (line ' + e.lineno + ':' + e.colno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    send('console', 'error', ['Unhandled rejection: ' + ((r && (r.stack || r.message)) || String(r))]);
  });
  send('ready', 'info', []);
})();
<\/script>`;

  const EXT_MAP = {
    html: 'html', svg: 'svg', jsx: 'jsx', css: 'css', js: 'js', ts: 'ts',
    python: 'py', json: 'json', bash: 'sh', markdown: 'md', sql: 'sql',
    yaml: 'yml', xml: 'xml',
  };

  const LANG_ALIASES = {
    html: 'html', htm: 'html', xhtml: 'html', svg: 'svg',
    jsx: 'jsx', tsx: 'jsx', react: 'jsx',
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
    if (lang === 'jsx') return 'jsx';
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

  function titleFor(code, lang) {
    const t = /<title[^>]*>([^<]{1,60})<\/title>/i.exec(code);
    if (t) return t[1].trim();
    const h1 = /<h1[^>]*>([^<]{1,60})<\/h1>/i.exec(code);
    if (h1) return h1[1].replace(/\s+/g, ' ').trim();
    const first = (code.split('\n').find((l) => l.trim()) || '').trim();
    return first.slice(0, 48) || `${lang} block`;
  }

  function looksTailwind(code) {
    const attrs = code.match(/class(?:Name)?\s*=\s*["'`][^"'`]*["'`]/g);
    if (!attrs) return false;
    return /\b(flex|grid|hidden|items-center|justify-center|justify-between|gap-\d|p[xytblr]?-\d|m[xytblr]?-\d|w-\d|h-\d|text-(?:xs|sm|base|lg|xl|\d?xl)|font-(?:bold|semibold|medium|mono)|bg-(?:slate|gray|zinc|neutral|white|black|indigo|blue|emerald|rose|amber|violet)|rounded|shadow|max-w-|min-h-)\b/.test(
      attrs.join(' ')
    );
  }

  /* -------------------------------------------------- doc builders */

  function frameDoc(head, body, withShim) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${withShim ? CONSOLE_SHIM : ''}${head}</head><body>${body}</body></html>`;
  }

  function injectIntoHead(html, extra) {
    if (!extra) return html;
    if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}\n${extra}`);
    if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}\n<head>${extra}</head>`);
    if (/<!doctype[^>]*>/i.test(html)) return html.replace(/<!doctype[^>]*>/i, (m) => `${m}\n<head>${extra}</head>`);
    return frameDoc(extra, html, false);
  }

  function stripModuleSyntax(code) {
    let src = code
      .replace(/^[ \t]*import\s+['"][^'"]+['"];?[ \t]*$/gm, '')
      .replace(/^[ \t]*import\s+(?:type\s+)?(?:\*\s+as\s+\w+|\w+(?:\s*,\s*\{[^}]*\})?|\{[^}]*\})\s+from\s+['"][^'"]+['"];?[ \t]*$/gm, '');

    let defaultName = null;
    src = src.replace(/^[ \t]*export\s+default\s+(function|class)\s+([A-Z]\w*)/m, (_, kw, name) => {
      defaultName = name;
      return `${kw} ${name}`;
    });
    if (!defaultName) {
      src = src.replace(/^[ \t]*export\s+default\s+/m, () => {
        defaultName = '__VC_Default__';
        return 'const __VC_Default__ = ';
      });
    }

    src = src
      .replace(/^[ \t]*export\s+(?=(?:const|let|var|function|class|async)\b)/gm, '')
      .replace(/^[ \t]*export\s*\{[^}]*\};?[ \t]*$/gm, '');

    return { src, defaultName };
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

  function findFallbackComponent(src) {
    if (/\b(?:function|class|const|let|var)\s+App\b/.test(src)) return 'App';
    const re = /\b(?:function|class|const|let|var)\s+([A-Z][A-Za-z0-9_]*)\b/g;
    let m;
    while ((m = re.exec(src))) return m[1];
    return null;
  }

  function buildNodeCliDoc(code, withShim) {
    const safe = rewriteNodeCliImports(code).replace(/<\/script/gi, '<\\/script');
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

  function clearScreen() {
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
    if (term.childNodes.length > 2000) {
      for (var i = 0; i < 200; i++) {
        if (term.firstChild) term.removeChild(term.firstChild);
      }
    }
    var sp = document.createElement('span');
    var fg = overrideColor || curStyle.fg;
    if (fg) sp.style.color = fg;
    if (!overrideColor && curStyle.bg) sp.style.backgroundColor = curStyle.bg;
    if (!overrideColor && curStyle.bold) sp.style.fontWeight = '700';
    if (!overrideColor && curStyle.dim) sp.style.opacity = '0.68';
    if (!overrideColor && curStyle.italic) sp.style.fontStyle = 'italic';
    if (!overrideColor && curStyle.underline) sp.style.textDecoration = 'underline';
    sp.textContent = text;
    term.appendChild(sp);
  }

  function writeOut(raw, overrideColor) {
    var s = String(raw == null ? '' : raw).replace(/\\r\\n/g, '\\n').replace(/\\r/g, '');
    if (overrideColor) {
      appendSpan(s, overrideColor);
      term.scrollTop = term.scrollHeight;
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
    term.scrollTop = term.scrollHeight;
  }

  function fmt(a) {
    try {
      if (a instanceof Error) return a.stack || (a.name + ': ' + a.message);
      if (typeof a === 'string') return a;
      if (typeof a === 'undefined') return 'undefined';
      if (typeof a === 'function') return '[Function ' + (a.name || 'anonymous') + ']';
      if (typeof a === 'symbol') return a.toString();
      if (a === null) return 'null';
      if (typeof a === 'bigint') return a.toString() + 'n';
      if (typeof a === 'object') {
        var seen = [];
        return JSON.stringify(a, function (k, v) {
          if (typeof v === 'object' && v !== null) {
            if (seen.indexOf(v) >= 0) return '[Circular]';
            seen.push(v);
          }
          if (typeof v === 'function') return '[Function]';
          if (typeof v === 'bigint') return v.toString() + 'n';
          return v;
        }, 2);
      }
      return String(a);
    } catch (e) { return String(a); }
  }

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
      if (!(err && err.__vcsExit)) writeOut(fmt(err) + '\\n', '#ff9d9d');
    }
    if (!closed && !exited) input.focus();
  });

  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (lvl) {
    var orig = console[lvl] ? console[lvl].bind(console) : function () {};
    console[lvl] = function () {
      if (lvl === 'error' && arguments.length === 1 && arguments[0] && arguments[0].__vcsExit) return;
      var color = lvl === 'error' ? '#ff9d9d' : lvl === 'warn' ? '#ffd68a' : lvl === 'info' ? '#93c5fd' : '';
      writeOut(Array.prototype.map.call(arguments, fmt).join(' ') + '\\n', color);
      try { orig.apply(null, arguments); } catch (e) {}
    };
  });
  console.clear = clearScreen;
  console.table = function (data) { writeOut(fmt(data) + '\\n'); };

  window.addEventListener('error', function (e) {
    if (e.error && e.error.__vcsExit) { e.preventDefault(); return; }
    writeOut((e.message || 'Script error') + (e.lineno ? ' (line ' + e.lineno + ':' + e.colno + ')' : '') + '\\n', '#ff9d9d');
  });
  window.addEventListener('unhandledrejection', function (e) {
    if (e.reason && e.reason.__vcsExit) { e.preventDefault(); return; }
    writeOut('Unhandled rejection: ' + fmt(e.reason) + '\\n', '#ff9d9d');
  });

  var mod = { exports: {} };
  req.main = mod;

  window.__vcsRun = function (userFn) {
    Promise.resolve()
      .then(function () { return userFn(mod.exports, req, mod, 'script.js', '/', proc); })
      .catch(function (err) {
        if (err && err.__vcsExit) return;
        writeOut(fmt(err) + '\\n', '#ff9d9d');
      });
  };
})();
<\/script>
<script>
window.__vcsRun(async function (exports, require, module, __filename, __dirname, process) {
${safe}
});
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
      if (isFull) return injectIntoHead(code, `${withShim ? CONSOLE_SHIM : ''}\n${tw}`);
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
      const { src, defaultName } = stripModuleSyntax(code);
      const comp = defaultName || findFallbackComponent(src);
      const alreadyMounts = /createRoot\s*\(|ReactDOM\.render\s*\(/.test(stripComments(src));
      const mount = alreadyMounts || !comp
        ? ''
        : `var __r=document.getElementById('root');if(__r&&typeof ${comp}!=='undefined'){ReactDOM.createRoot(__r).render(React.createElement(${comp}));}`;
      const safe = src.replace(/<\/script/gi, '<\\/script');
      const tw = looksTailwind(code) ? TAILWIND_CDN : '';
      return frameDoc(
        `${REACT_CDN}${tw}<style>html,body{margin:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}</style>`,
        `<div id="root"></div><script type="text/babel" data-presets="react">(function(useState,useEffect,useRef,useMemo,useCallback,useReducer,useContext,useLayoutEffect,Fragment,memo,createContext,forwardRef){(function(){try{\n${safe}\n${mount}\n}catch(e){console.error(e);}})();})(React.useState,React.useEffect,React.useRef,React.useMemo,React.useCallback,React.useReducer,React.useContext,React.useLayoutEffect,React.Fragment,React.memo,React.createContext,React.forwardRef);<\/script>`,
        withShim
      );
    }

    if (kind === 'js') {
      const targetId = /#root|['"]root['"]/.test(code) ? 'root' : 'app';
      const safe = code.replace(/<\/script/gi, '<\\/script');
      return frameDoc(
        '<style>html,body{margin:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}</style>',
        `<div id="${targetId}"></div><script>try{\n${safe}\n}catch(e){console.error(e);}<\/script>`,
        withShim
      );
    }

    if (kind === 'js-console') {
      const safe = code.replace(/<\/script/gi, '<\\/script');
      const runner = `<pre id="__vc_out" style="margin:0;padding:14px;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#d6dcf0;white-space:pre-wrap;word-break:break-word"></pre>
<script>
(async function () {
  var out = document.getElementById('__vc_out');
  var count = 0;
  var emptyNote = null;
  function fmt(a) {
    try {
      if (a instanceof Error) return a.stack || (a.name + ': ' + a.message);
      if (typeof a === 'object' && a !== null) return JSON.stringify(a, null, 2);
      return String(a);
    } catch (e) { return String(a); }
  }
  function write(lvl, args) {
    if (emptyNote) { emptyNote.remove(); emptyNote = null; }
    count++;
    var row = document.createElement('div');
    if (lvl === 'error') row.style.color = '#ff9d9d';
    else if (lvl === 'warn') row.style.color = '#ffd68a';
    row.textContent = Array.prototype.map.call(args, fmt).join(' ');
    out.appendChild(row);
  }
  ['log', 'info', 'warn', 'error'].forEach(function (lvl) {
    var prev = console[lvl] ? console[lvl].bind(console) : function () {};
    console[lvl] = function () {
      write(lvl, arguments);
      try { prev.apply(null, arguments); } catch (e) {}
    };
  });
  try {
    ${safe}
    if (count === 0) {
      emptyNote = document.createElement('div');
      emptyNote.style.color = '#8c95ab';
      emptyNote.textContent = 'Finished with no console output.';
      out.appendChild(emptyNote);
    }
  } catch (e) {
    console.error(e);
  }
})();
<\/script>`;
      return frameDoc(
        '<style>html,body{margin:0;background:#0d0f15;color:#d6dcf0}</style>',
        runner,
        withShim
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
  @media (max-width: 768px) {
    #panel { inset: 10px 8px 164px 8px; width: auto; height: auto; min-width: 0; min-height: 0; resize: none; }
  }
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
  const elClose = shadow.getElementById('btn-close');
  const elNotice = shadow.getElementById('notice');
  const elFrame = shadow.getElementById('frame');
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

  function pushConsole(level, text) {
    elConsole.hidden = false;
    const row = document.createElement('div');
    row.className = `c-${level}`;
    row.textContent = `${level}: ${text}`;
    elConsole.append(row);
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
    if (d.type === 'console') {
      const lvl = ['log', 'info', 'warn', 'error'].includes(d.level) ? d.level : 'log';
      pushConsole(lvl, (d.args || []).join(' '));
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
      found.push({
        lang,
        kind: previewKindFor(lang, code),
        code,
        title: titleFor(code, lang),
        lines: code.split('\n').length,
      });
    }
    blocks = found;
    elLauncher.textContent = found.length ? `◈ Sandbox (${found.length})` : '◈ Sandbox';
    refreshSelect();
  }

  function refreshSelect() {
    if (blocks.length === 0) {
      lastSelectSig = '';
      elSelect.innerHTML = '';
      activeIndex = -1;
      elSelect.disabled = true;
      return;
    }
    const sig = blocks.map((b) => `${b.lang}|${b.title}|${b.lines}`).join(';;');
    if (sig !== lastSelectSig || elSelect.options.length !== blocks.length) {
      lastSelectSig = sig;
      const prev = elSelect.value;
      elSelect.innerHTML = '';
      blocks.forEach((b, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `${i + 1}. [${b.lang}] ${b.title} (${b.lines}L)`;
        elSelect.append(opt);
      });
      elSelect.disabled = false;
      if (activeIndex < 0 || activeIndex >= blocks.length) {
        activeIndex = blocks.length - 1;
      } else if (prev !== '' && Number(prev) < blocks.length) {
        activeIndex = Number(prev);
      }
    }
    elSelect.value = String(activeIndex);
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
          elFrame.srcdoc = doc;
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

  elLauncher.addEventListener('click', () => {
    const opening = elPanel.hidden;
    elPanel.hidden = !opening;
    if (opening) {
      scanBlocks();
      if (blocks.length) activeIndex = blocks.length - 1;
      refreshSelect();
      renderActive(true);
    }
  });

  elClose.addEventListener('click', () => {
    elPanel.hidden = true;
    clearTimeout(readyTimer);
  });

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
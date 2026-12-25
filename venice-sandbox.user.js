// ==UserScript==
// @name         Venice Live Code Sandbox
// @namespace    local.venice.sandbox
// @version      1.7.0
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
    '<script crossorigin src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"><\/script>';

  const BABEL_CDN = '<script crossorigin src="https://unpkg.com/@babel/standalone@7.29.9/babel.min.js"><\/script>';

  const TAILWIND_CDN = '<script src="https://cdn.tailwindcss.com/3.4.17"><\/script>';

  const EXT_MAP = {
    html: 'html', svg: 'svg', jsx: 'jsx', css: 'css', js: 'js', ts: 'ts',
    python: 'py', json: 'json', bash: 'sh', markdown: 'md', sql: 'sql',
    yaml: 'yml', xml: 'xml',
  };

  const LANG_ALIASES = {
    html: 'html', htm: 'html', xhtml: 'html', svg: 'svg',
    jsx: 'jsx', tsx: 'tsx', react: 'jsx', javascriptreact: 'jsx', typescriptreact: 'tsx',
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

  // Splits JavaScript into words, strings, comments and single characters. Each part knows the
  // part before it (prev, not counting spaces and comments) and the bracket it's in (inside).
  function splitJs(code) {
    const PART = /(\s+)|(\/\/.*|\/\*[^]*?(?:\*\/|$)|^#!.*)|('(?:\\[^]|[^'\\\n])*'|"(?:\\[^]|[^"\\\n])*")|([\w$\u0080-\uffff]+)|(=>|\+\+|--|\.\.\.|[^])/y;
    const REGEX = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y;
    const TEMPLATE = /(?:\\[^]|\$(?!\{)|[^`\\$])*(?:`|\$\{|$)/y;
    const parts = [];
    const open = [];
    let prev = null;
    let at = 0;

    const read = (pattern, from) => {
      pattern.lastIndex = from;
      return pattern.exec(code);
    };
    const add = (type, text, extra) => {
      const part = { type, text, at, prev, inside: open[open.length - 1] || null, ...extra };
      parts.push(part);
      at += text.length;
      if (type !== 'space' && type !== 'comment') prev = part;
      return part;
    };
    // A slash starts a regular expression where a value could start, and divides anywhere else.
    const valueCanStart = () => {
      if (!prev) return true;
      if (prev.type === 'word') {
        return /^(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(prev.text) &&
          !(prev.prev && prev.prev.text === '.');
      }
      if (prev.type !== 'mark') return false;
      if (prev.text === '<' && prev.at === at - 1) return false; // a closing tag in JSX
      if (prev.text === ')') return /^(?:if|while|for|with)$/.test(prev.open && prev.open.prev ? prev.open.prev.text : '');
      if (prev.text === '}') return Boolean(prev.open) && prev.open.block;
      return !/^(?:\]|\.|\+\+|--)$/.test(prev.text);
    };
    const readTemplate = (start) => {
      const text = code.slice(at, at + start) + read(TEMPLATE, at + start)[0];
      const more = text.endsWith('${') && !/(?:^|[^\\])(?:\\\\)*\\\$\{$/.test(text);
      const part = add('template', text);
      if (more) open.push(part);
    };

    while (at < code.length) {
      const [text, space, comment, string, word] = read(PART, at);
      const holder = open[open.length - 1];
      if (space) add('space', text);
      else if (comment) add('comment', text);
      else if (string) add('string', text);
      else if (word) add('word', text);
      else if (text === '`') readTemplate(1);
      else if (text === '}' && holder && holder.type === 'template') {
        open.pop();
        readTemplate(1);
      } else if (text === '/' && valueCanStart() && read(REGEX, at)) add('regex', read(REGEX, at)[0]);
      else if (/[([{]/.test(text)) {
        const block = !prev || /^(?:[;{})]|=>|else|do|try|finally)$/.test(prev.text);
        open.push(add('mark', text, { block }));
      } else if (/[)\]}]/.test(text)) {
        const match = holder && holder.text === { ')': '(', ']': '[', '}': '{' }[text];
        if (match) open.pop();
        add('mark', text, { open: match ? holder : null });
      } else add('mark', text);
    }
    parts.unclosed = open.length;
    return parts;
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

  function looksLikeDomJs(code) {
    const stripped = stripComments(code);
    return /\b(document|window|localStorage|sessionStorage|querySelector|getElementById|addEventListener|ReactDOM|createRoot|requestAnimationFrame)\b/.test(stripped);
  }

  /* -------------------------------------------------- what kind of code is it? */

  // The same code is looked at several times in a row, so keep the last result.
  const lastSplit = {};
  function partsOf(code) {
    if (lastSplit.code !== code) Object.assign(lastSplit, { code, parts: splitJs(code) });
    return lastSplit.parts;
  }

  // JavaScript without its comments and without what is inside strings, so that the text of a
  // program can't be mistaken for its code.
  function bareJs(code) {
    const stand = { comment: ' ', string: "''", template: '``', regex: '/x/' };
    return partsOf(code).map((part) => stand[part.type] || part.text).join('');
  }

  // Tags where a value goes, like return <p> or => <Card, are JSX. Older code calls React by name.
  function looksLikeJsx(code) {
    const bare = bareJs(code);
    return (
      (/(?:^|[(,=?:[{}>&|;]|\breturn|\bdefault)\s*<(?:[A-Za-z][\w.:-]*(?=[\s/>])|>)/.test(bare) && /<\/|\/>/.test(bare)) ||
      /\buse(?:State|Effect|Ref|Memo|Callback|Reducer|Context|LayoutEffect|Id|Transition|DeferredValue)\s*[(<]/.test(bare) ||
      /\bReactDOM\b|\bReact\.[a-z]/i.test(bare) ||
      /\b(?:from\s*|import\s*|require\s*\(\s*)['"]react(?:-dom)?(?:\/[\w-]+)?['"]/.test(code)
    );
  }

  function looksTyped(code) {
    const bare = bareJs(code);
    return (
      /^[ \t]*(?:export\s+)?(?:declare\s+)?(?:interface\s+\w+[^\n{=(]*\{|type\s+\w+(?:<[^=\n]*>)?\s*=|enum\s+\w+\s*\{)/m.test(bare) ||
      /\bimport\s+type\b|\buse(?:State|Ref|Reducer|Memo)<|\b(?:const|let|var)\s+\w+\s*:\s*[A-Za-z]/.test(bare) ||
      /\(\s*(?:\w+|\{[^{}]*\})\??\s*:\s*(?:\{|[A-Z]\w*\b|(?:string|number|boolean|any|unknown)\b)/.test(bare) ||
      /\)\s*:\s*(?:[A-Z][\w.]*|string|number|boolean|void|any)(?:<[^>]*>|\[\]|\s*\|\s*\w+)*\s*(?:=>|\{)/.test(bare)
    );
  }

  const HTML_TAG = /^<(?:html|head|body|div|section|main|header|footer|nav|article|aside|form|button|input|label|select|textarea|table|t[rdh]|thead|tbody|[uod]l|li|p|h[1-6]|span|a|img|video|audio|canvas|iframe|script|style|link|meta|title|details|dialog|fieldset|figure|picture|blockquote|pre|code|em|strong|b|i|small|br|hr|center|marquee|[a-z]+-[\w-]+)\b/i;

  // After a reload, the code blocks of an older chat seem to come without their language. Then
  // the code itself has to tell.
  function guessLang(code) {
    const t = code.replace(/^(?:\s|<!--[^]*?-->|<\?xml[^>]*>)+/, '');
    if (/^<!doctype\s+html|^<html[\s>]/i.test(t)) return 'html';
    if (/^<svg[\s>]/i.test(t)) return 'svg';
    if (/^<\?php/.test(t)) return 'php';
    if (/^<(?:template|script\s+setup)\b/.test(t)) return 'vue';
    if (/^<[A-Za-z>]/.test(t)) {
      const markup = t.replace(/<(script|style)\b[^]*?<\/\1>/gi, '');
      if (/<[A-Z][\w.]*[\s/>]|<>|\sclassName=|<[^>]*\s[\w-]+=\{|\{\/\*|>\s*\{[\w.]+(?:\(|\}|\s*(?:&&|\?))/.test(markup)) return 'jsx';
      return HTML_TAG.test(t) ? 'html' : 'xml';
    }

    // An error message, or lines with their numbers like the ones it quotes: > 12 | const x = 1;
    if (/^(?:Uncaught|Unhandled|Syntax error|Warning:|\w*(?:Error|Exception)(?: \[[\w-]+\])?: )/.test(t) || /^(?:[ \t>]*\d*[ \t]*\|[^\n]*(?:\n|$))+$/.test(code)) return 'text';
    const firstLine = t.split('\n').find((line) => line.trim() && !/^\s*#/.test(line)) || '';
    if (/^\s*(?:\$\s+\S|export\s+[A-Z_]+=|(?:sudo\s+)?(?:npm|npx|yarn|pnpm|bun|node|python3?|pip3?|git|cd|mkdir|curl|brew|apt(?:-get)?|docker)\s+[\w./@-])/.test(firstLine)) return 'bash';
    if (/^[[{]/.test(t)) {
      try {
        JSON.parse(t);
        return 'json';
      } catch { /* not JSON, then */ }
    }

    const css = t.replace(/\/\*[^]*?\*\//g, '').trim();
    if (/^@(?:charset|import|layer|media|supports|container|font-face|keyframes|property|tailwind|theme|apply|page|custom-\w+)\b/.test(css)) return 'css';
    if (
      !/^(?:export|import|var|class|if|for|while|do|async|type|interface|enum|declare|namespace|module|switch|try|struct|impl|trait|pub|public)\b|=>|\b(?:const|let|function|return|extends)\b/.test(css) &&
      /^(?:[^{}'"`;=()]|\[[^\]\n]*\]|\((?:[^(){};]|\([^(){};]*\))*\))+\{\s*(?:-{0,2}[a-z][\w-]*\s*:\s*[^;{}]+[;}]|\}|&|[.#:>][^{};]*\{)/i.test(css)
    ) return 'css';

    if (looksLikeJsx(code)) return looksTyped(code) ? 'tsx' : 'jsx';

    const bare = bareJs(code);
    if (/^\s*(?:(?:async\s+)?def\s+\w+\s*\(|class\s+\w+[^{;]*:\s*$|from\s+[\w.]+\s+import\b|import\s+[\w.]+(?:\s+as\s+\w+)?\s*$|elif\b|(?:if|for|while|with)\s[^{}]*:\s*$|print\s*\()/m.test(bare)) return 'python';
    if (/^\s*(?:(?:pub\s+)?fn\s+\w|func\s+[\w(]|fun\s+\w|#include\b|using\s+[\w.]+;|package\s+[\w.]+;?\s*$|public\s+(?:static\s+|final\s+|class\s)|struct\s+\w|impl\b|let\s+mut\b|end\s*$)|\bprintln\b|\bfmt\.\w|\bSystem\.out\b|\bConsole\.Write|\bstd::|:=/m.test(bare)) return 'text';
    if (
      /(?:^|[;{}])\s*(?:const|let|var)\s+[\w$[{]|\bfunction\b\s*\*?\s*[\w$]*\s*\(|=>\s*[^\s=]|^\s*(?:import|export)\s+[\w${*'"]|^\s*class\s+\w+[^\n{]*\{/m.test(bare) ||
      /\b(?:console|document|window|localStorage|sessionStorage|process|module)\s*\.\s*\w+\s*(?:[(=.[]|$)|\brequire\s*\(|\bawait\s+\w/m.test(bare) ||
      /^\s*(?:interface|type|enum)\s+\w+/m.test(bare)
    ) return looksTyped(code) ? 'ts' : 'js';
    return 'text';
  }

  // How Venice builds its page
  const PAGE = {
    message: '.assistant, [data-message-id]',
    foldable: '.assistant .chakra-collapse', // a part of an answer, with its heading right before it
    text: '.prose', // an answer, a question, or what the model thought first
    block: '.codeblock',
    language: '.code-block-header > span',
  };

  // The language Venice gives for a block, if it does, and the file name some models put behind it
  function labelOf(codeEl, preEl) {
    const fromClass = /(?:language|lang)-([^\s"']+)/i.exec(`${codeEl?.className || ''} ${preEl?.className || ''}`);
    const shown = preEl?.closest(PAGE.block)?.querySelector(PAGE.language)?.textContent.trim() || '';
    const labels = [
      fromClass && fromClass[1],
      ...[codeEl, preEl].flatMap((el) => [el?.getAttribute('data-language'), el?.getAttribute('data-lang')]),
      // Words like "text" only say that the model gave no language.
      /^(?!(?:plain)?te?xt$|code$|none$)[\w+#.-]+(?:[:=]\S+)?$/i.test(shown) && shown,
    ];
    return labels.map((label) => String(label || '').trim()).find(Boolean) || '';
  }

  // Everything about a block that follows from its label, its code and the lines above it
  function readBlock(label, code, above = []) {
    const [, name, path] = /^([\w+#.-]*)[:=]?(.*)$/.exec(label);
    const lang = name ? LANG_ALIASES[name.toLowerCase()] || name.toLowerCase() : guessLang(code);
    const kind = previewKindFor(lang, code);
    return {
      lang, kind, code,
      whole: looksWhole(code, kind),
      title: titleFor(code, lang),
      lines: code.split('\n').length,
      file: readFile(lang, code, above, /\.\w+$/.test(path) ? path : ''),
    };
  }

  function previewKindFor(lang, code) {
    if (lang === 'html') return 'html';
    if (lang === 'svg') return 'svg';
    if (lang === 'jsx' || lang === 'tsx') return 'jsx';
    if (lang === 'ts' && looksLikeJsx(code)) return 'jsx';
    if (lang === 'css') return 'css';
    if (lang === 'js') {
      if (looksLikeJsx(code)) return 'jsx';
      if (hasLocalImport(code)) return null;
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
      return "This script imports other files, and not all of them are in this chat, so it can't run.";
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
    // Nor does the first line of a comment like /* ------- *
    const isRuler = (line = '') => /^(?:\/\/|\/?\*|<!--|--|#)[^\p{L}\d{}]*$/u.test(line);
    const first = lines.find((line) => !isRuler(line) && !(isScript && opener.test(line))) || code.trim();
    return (isRuler(lines[0]) ? first.replace(/^(?:\/\/+|\/?\*+|#+)\s*/, '') : first).slice(0, 48) || `${lang} block`;
  }

  // Replies often quote pieces of a program next to the program itself. A piece is code that
  // stops halfway, shows nothing when it runs, or needs parts of a page that aren't there.
  function looksWhole(code, kind) {
    if (!kind) return false;
    if (kind === 'svg' || kind === 'css') return true;
    if (kind === 'html') {
      // Only an empty box that a script from another block will fill
      const { mount, has } = readPage(code);
      if (mount && !has.script && !/<script\b[^>]*\ssrc\s*=\s*["']?(?:https?:)?\/\//i.test(code)) return false;
      const unseen = /<!--[^]*?-->|<(?:link|meta|base)\b[^>]*>|<\/?head\b[^>]*>|<(title|style)\b[^]*?<\/\1>|<script\b[^>]*\ssrc\s*=[^>]*>\s*<\/script>/gi;
      return code.replace(unseen, '').trim() !== '';
    }
    const bare = bareJs(code);
    // Quotes in the text of JSX can confuse one of these, but hardly both.
    const isBalanced = (text) => text.split('{').length === text.split('}').length;
    if (!isBalanced(bare) && !isBalanced(stripComments(code))) return false;
    if (kind === 'node-cli') return true;
    if (kind === 'jsx') {
      if (/^\s*</.test(bare) || /\bcreateRoot\s*\(|\bReactDOM\.render\s*\(/.test(bare)) return true;
      const hasMarkup = /<\/|\/>|\bcreateElement\s*\(/.test(bare);
      return hasMarkup && /\bexport\s+default\b|\b(?:function|class|const|let|var)\s+[A-Z]/.test(bare);
    }
    return !needsAPage(code) && readScript(code).acts && /\bconsole\.\w+\s*\(|\b(?:alert|confirm|prompt)\s*\(|\bdocument\.(?:body|write)|\.(?:innerHTML|textContent|innerText|append|appendChild|prepend|replaceChildren|insert\w+)\b/.test(bare);
  }

  // Whether a script looks for elements that it doesn't make itself, like the script.js of an
  // answer that comes with its own HTML. The preview only provides #app or #root.
  function needsAPage(code) {
    const wanted = [];
    let own = '';
    for (const { type, text, prev } of partsOf(code)) {
      const call = type === 'string' && prev && prev.text === '(' && prev.prev ? prev.prev.text : '';
      if (/^getElements?By/.test(call)) wanted.push(text.slice(1, -1));
      else if (/^querySelector/.test(call)) wanted.push(...(text.match(/[#.][\w-]+/g) || text.match(/[a-z][\w-]*/i) || []));
      else if (type === 'string' || type === 'template') own += `${text}\n`;
    }
    return wanted.map((name) => name.replace(/^[#.]/, '')).some((name) => !/^(?:app|root|body|html|head)$/.test(name) && !own.includes(name));
  }

  /* -------------------------------------------------- projects: code split over several blocks */

  // What a file can be in a project
  const ROLES = { html: 'page', css: 'style', js: 'script', jsx: 'script', ts: 'script', tsx: 'script', json: 'data', svg: 'image' };
  const ENDINGS = { page: /\.html?$/i, style: /\.(?:css|s[ac]ss|less)$/i, script: /\.[cm]?[jt]sx?$/i, data: /\.json$/i, image: /\.svg$/i };
  const roleOfPath = (path) => Object.keys(ENDINGS).find((role) => ENDINGS[role].test(path)) || 'script';

  const FILE_NAME = /(?:(?:\([\w-]+\)|\[[\w.-]+\]|[\w@$~.-])+\/)*(?:\[[\w.-]+\]|[\w@$~.-])+\.(?:html?|css|s[ac]ss|less|[cm]?[jt]sx?|json|svg)(?![\w-]|[./]\w)/gi;
  // These look like file names, but a text that mentions them means the library.
  const LIBRARY = /^(?:alpine|angular|anime|babylon|backbone|brain|chart|d3|day|discord|electron|ember|express|fabric|handlebars|highlight|howler|jquery|knockout|konva|leaflet|lodash|marked|math|matter|ml5|moment|mustache|nest|next|node|nuxt|p5|paper|particles|phaser|pixi|plotly|popper|prism|ramda|react|require|socket|solid|swiper|tensorflow|three|tone|typed|underscore|velocity|vue|zdog)\.js$/i;

  const shortPath = (path) => path.replace(/[?#].*$/, '').replace(/^(?:\.{0,2}\/|[@~]\/)+/, '');

  // How many names at the end of two paths are the same. "./components/Board" and
  // "src/components/Board.jsx" have two in common, "./components" and "components/index.js" one.
  function pathMatch(a, b) {
    const compare = (...paths) => {
      const [x, y] = paths.map((path) => path.split('/').reverse());
      const end = x.findIndex((part, i) => part !== y[i]);
      return end < 0 ? x.length : end;
    };
    const [x, y] = [a, b].map((path) => shortPath(path).toLowerCase().replace(/\.(?:html?|css|s[ac]ss|less|[cm]?[jt]sx?|json|svg)$/, ''));
    return Math.max(compare(x, y), compare(x.replace(/\/index$/, ''), y.replace(/\/index$/, '')));
  }

  // Whether two names mean the same file. One of them can have more folders in front.
  const isSameFile = (a, b) => pathMatch(a, b) >= Math.min(...[a, b].map((name) => shortPath(name).split('/').length));

  // A file name in a comment on the first line: // src/App.jsx, /* style.css */, <!-- index.html -->
  function nameInCode(code) {
    const comment = /^\s*(?:<!doctype[^>]*>\s*|(['"])use \w+\1;?\s*)?(?:\/\/|\/\*|<!--|\{\/\*)[^\w@([]*(?:(?:file(?:name)?|path)\b[^\w@([]*)?/i.exec(code);
    if (!comment) return '';
    FILE_NAME.lastIndex = comment[0].length;
    const name = FILE_NAME.exec(code);
    FILE_NAME.lastIndex = 0;
    return name && name.index === comment[0].length ? shortPath(name[0]) : '';
  }

  // A file name in the lines above a block, nearest first: "### src/App.jsx", "Save this as index.html:"
  function nameAbove(lines, role, { main, needs = [] }) {
    for (const [i, line] of lines.entries()) {
      if (i && line.length > 70) continue; // further up, only a heading is about this block
      const names = (line.replace(/\bhttps?:\S+/g, ' ').match(FILE_NAME) || []).filter((name) => roleOfPath(name) === role && !LIBRARY.test(name));
      const own = names.filter((name) => !needs.some((need) => roleOfPath(need.path) === role && pathMatch(need.path, name)));
      const name = own.find((path) => main && pathMatch(main, path)) || own[0];
      if (name) return shortPath(name);
    }
    return '';
  }

  const rowsOf = (code) => new Set(code.split('\n').map((line) => line.trim()).filter((line) => line.length > 3));
  const wordsIn = (text) => new Set(text.match(/[\w$-]{2,}/g));
  const joined = (...sets) => new Set(sets.flatMap((set) => [...set]));

  // Which part of one set is in another one too, from 0 to 1
  function share(some, all) {
    let count = 0;
    some.forEach((item) => { if (all.has(item)) count += 1; });
    return some.size ? count / some.size : 0;
  }

  /* What a file asks of others and what it has to offer. "marks" is what makes it recognizable
     in another version: the names in it, or the selectors of a stylesheet. */

  const attributeOf = (tag, name) => {
    const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
    return found ? found[1] ?? found[2] ?? found[3] : '';
  };

  // The path of a file that comes with the page, or '' for an address on the internet
  function localPath(address) {
    // Templates of Flask and Django: {{ url_for('static', filename='style.css') }}, {% static 'style.css' %}
    const template = /\bfilename\s*=\s*['"]([^'"]+)|\{%\s*static\s+['"]([^'"]+)/.exec(address);
    if (template) return template[1] || template[2];
    return /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\{|\s*$)/i.test(address) ? '' : address.trim();
  }

  // The scripts and stylesheets of a page. "way" says when a script runs: right "here", "late"
  // (when the rest of the page is there), as a "module", or through the page's own "babel".
  function readPage(code) {
    const refs = [];
    const needs = []; // data that its own scripts fetch
    const has = { style: false, script: false };
    for (const { 0: all, 1: css, 2: open, 3: js, index: at } of code.matchAll(/<!--[^]*?-->|<style\b[^>]*>([^]*?)<\/style\s*>|(<script\b[^>]*>)([^]*?)<\/script\s*>|<link\b[^>]*>/gi)) {
      const ref = { at, end: at + all.length, tag: open || all };
      if (css) has.style = has.style || css.trim() !== '';
      else if (/^<link/i.test(all) && /\bstylesheet\b/i.test(attributeOf(all, 'rel'))) {
        const path = localPath(attributeOf(all, 'href'));
        if (path) refs.push({ ...ref, role: 'style', path });
      } else if (open) {
        const type = attributeOf(open, 'type').toLowerCase();
        const way = /^text\/(?:babel|jsx)/.test(type) ? 'babel' : type === 'module' ? 'module'
          : type && !/(?:java|ecma)script/.test(type) ? '' : /\s(?:defer|async)\b/i.test(open) ? 'late' : 'here';
        const address = attributeOf(open, 'src');
        const path = localPath(address);
        if (!way) continue;
        if (address) {
          if (path || way === 'late') refs.push({ ...ref, role: 'script', way, path });
          continue;
        }
        const asks = readScript(js).needs;
        needs.push(...asks.filter((need) => need.fetched));
        if (way === 'module' && asks.some((need) => need.local && !need.fetched)) {
          refs.push({ ...ref, role: 'script', way: 'inline', path: '', code: js, line: code.slice(0, at + open.length).split('\n').length });
        } else if (!/^\s*(?:tailwind\.config\s*=[^]*)?$/.test(js)) has.script = true;
      }
    }
    const markup = code.replace(/<(script|style)\b[^]*?<\/\1\s*>/gi, '');
    const marks = new Set(Array.from(markup.matchAll(/\s(?:id|class)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)).flatMap((found) => (found[1] || found[2] || '').split(/\s+/)).filter(Boolean));
    const calls = new Set(Array.from(markup.matchAll(/\son\w+\s*=\s*["']\s*(\w+)\s*\(/gi), (found) => found[1]));
    const body = markup.replace(/<!--[^]*?-->|<head\b[^]*?<\/head\s*>|<noscript\b[^]*?<\/noscript\s*>|<title\b[^]*?<\/title\s*>/gi, '');
    const root = /<(\w+)[^>]*\sid\s*=\s*["']?(root|app|__next|main)\b[^>]*>\s*<\/\1>/i.exec(body);
    // An empty box for a script to fill, and nothing else
    const mount = root && !body.replace(root[0], '').replace(/<[^>]*>/g, '').trim() ? root[2] : '';
    const links = Array.from(markup.matchAll(/\s(?:href|action)\s*=\s*["']([^"']+)["']/gi), (found) => localPath(found[1])).filter((path) => /\.html?(?:$|[?#])/i.test(path));
    return { refs, needs, has, marks, calls, mount, links };
  }

  const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']?([\w@~./-]+\.css)["']?\s*\)?[^;]*;/g;

  function readStyle(code) {
    const css = code.replace(/\/\*[^]*?\*\//g, '');
    const selectors = (css.match(/[^{};]+(?=\{)/g) || []).map((selector) => selector.replace(/\s+/g, ' ').trim());
    const names = new Set(selectors.join(' ').match(/(?<=[.#])-?[A-Za-z_][\w-]*/g));
    const tags = new Set(selectors.join(' ').replace(/@[^{]*|[.#:[][\w-]+/g, ' ').match(/[a-z][a-z\d]*/g));
    const isGlobal = selectors.some((selector) => /^(?:\*|html\b|body\b|:root\b)/.test(selector)) || /@(?:tailwind|import|theme)\b/.test(css);
    const needs = Array.from(css.matchAll(CSS_IMPORT), (found) => found[1]).filter(localPath).map((path) => ({ path, names: [], local: true }));
    // Which property is set where, whatever its value is: ".card color"
    const sets = new Set(Array.from(css.matchAll(/([^{};]+)\{([^{}]*)\}/g)).flatMap(([, selector, body]) =>
      Array.from(body.matchAll(/(?:^|;)\s*([\w-]+)\s*:/g), (found) => `${selector.replace(/\s+/g, ' ').trim()} ${found[1]}`)));
    return { marks: new Set(selectors), names, tags, isGlobal, needs, sets };
  }

  // Imports, exports and top-level names of a script, and the elements it looks for in the page
  function readScript(code) {
    const parts = partsOf(code).filter(({ type }) => type !== 'space' && type !== 'comment');
    const needs = [];
    const gives = new Set();
    const declared = new Set();
    const wanted = new Set();
    let main = '';
    let hasMain = false;
    const startsLine = ({ prev, at }) => !prev || prev.text === ';' || code.slice(prev.at + prev.text.length, at).includes('\n');

    const isLocal = (path) => /^(?:\.{1,2}(?:\/|$)|\/|[@~]\/)/.test(path);
    const need = (path, names, extra) => needs.push({ path, names, local: isLocal(path), ...extra });
    // The names in "{ a, b as c, type D }", each as [there, here]
    const listed = (text) => ((/\{([^}]*)\}/.exec(text) || [])[1] || '').split(',').map((item) => item.trim().replace(/^type (?!as\b)/, ''))
      .filter(Boolean).map((item) => item.split(' as ').map((name) => name.trim()));
    // The next parts as text, up to a string or a limit
    const following = (from, limit) => {
      const end = parts.findIndex((part, i) => i > from && (part.type === 'string' || i - from > limit));
      const stop = end < 0 ? parts.length : end;
      return { text: parts.slice(from + 1, stop).map((part) => part.text).join(' '), string: parts[stop] && parts[stop].type === 'string' ? parts[stop].text.slice(1, -1) : '' };
    };

    parts.forEach(({ type, text, prev }, i) => {
      const next = parts[i + 1];
      if (type === 'string' && prev && prev.text === '(' && prev.prev) {
        const call = prev.prev.text;
        const value = text.slice(1, -1);
        if (call === 'require') {
          const names = /(?:const|let|var) (\{[^}]*\}) = require \($/.exec(parts.slice(Math.max(0, i - 40), i).map((part) => part.text).join(' '));
          need(value, names ? listed(names[1].replace(/ : /g, ' as ')).map(([name]) => name) : []);
        } else if (call === 'import') need(value, [], { later: true });
        else if (call === 'fetch' && localPath(value) && /\.(?:json|svg|html?|css)$/i.test(value)) needs.push({ path: value, names: [], local: true, fetched: true });
        else if (/^getElements?By/.test(call)) wanted.add(value);
        else if (/^querySelector/.test(call)) (value.match(/[#.][\w-]+/g) || []).forEach((name) => wanted.add(name.slice(1)));
        return;
      }
      if (type !== 'word' || (prev && prev.text === '.')) return;
      if (/^(?:function|class|const|let|var|interface|enum)$/.test(text)) {
        const name = next && next.text === '*' ? parts[i + 2] : next;
        if (name && name.type === 'word' && !/^(?:extends|enum)$/.test(name.text)) declared.add(name.text);
        // const [board, setBoard] = …, const { width, height: h } = …
        if (name && /^[[{]$/.test(name.text)) {
          for (let k = parts.indexOf(name) + 1; k < parts.length && parts[k].open !== name; k += 1) {
            if (parts[k].type === 'word' && parts[k].inside === name && parts[k + 1] && parts[k + 1].text !== ':') declared.add(parts[k].text);
          }
        }
      }
      if ((text !== 'import' && text !== 'export') || !startsLine(parts[i])) return;

      if (text === 'import') {
        if (next && next.type === 'string') need(next.text.slice(1, -1), []);
        const { text: clause, string: path } = following(i, 400);
        if (!path || !/ from$/.test(` ${clause}`)) return;
        const names = listed(clause).map(([name]) => name);
        const own = /^(?!type\b(?! from\b| ,))([\w$]+)(?= ,| from$)/.exec(clause);
        if (own) names.push('default');
        if (/\* as /.test(clause)) names.push('*');
        need(path, names, { as: own ? own[1] : '', typeOnly: /^type (?!from\b|,)/.test(clause) });
        return;
      }
      const { text: clause, string: path } = following(i, 60);
      if (/^default\b/.test(clause)) {
        hasMain = true;
        const named = /^default (?:async )?(?:function|class) (?:\* )?(?!extends\b)([\w$]+)/.exec(clause) || /^default (?!(?:async|function|class|new)\b)([\w$]+)\b(?! [.(=])/.exec(clause) || /^default [\w$ .]+\( ([A-Z][\w$]*)/.exec(clause);
        main = named ? named[1] : '';
      } else if (/^[{*]/.test(clause)) {
        const isFrom = /(?:\}|\*(?: as [\w$]+)?) from$/.test(clause);
        const names = listed(clause);
        names.forEach(([name, as = name]) => {
          if (as !== 'default') gives.add(as);
          else { hasMain = true; main = name; }
        });
        if (isFrom && path) need(path, names.length ? names.map(([name]) => name) : ['*'], { passesOn: true });
        if (isFrom && !names.length) gives.add('*');
      } else {
        const name = /^(?:declare )?(?:abstract )?(?:async )?(?:const|let|var|function|class|enum|type|interface|namespace) (?:\* )?([\w$]+)/.exec(clause);
        if (name) gives.add(name[1]);
        else (/^(?:const|let|var) [[{]([^=]*)[\]}]/.exec(clause) || ['', ''])[1].match(/[\w$]+/g)?.forEach((found) => gives.add(found));
      }
    });

    // Whether it does something by itself, rather than only define things: a statement that isn't a
    // definition, or a call of something it defined
    const acts = parts.some((part, i) => {
      const { type, text, prev, inside } = part;
      if (inside || type === 'string' || (prev && prev.text === '.')) return false;
      if (type === 'word' && declared.has(text) && parts[i + 1] && parts[i + 1].text === '(' && !(prev && /^(?:function|\*)$/.test(prev.text))) return true;
      const canStart = startsLine(part) && (!prev || prev.type !== 'mark' || /^[;)\]}]$/.test(prev.text));
      return canStart && (type === 'word'
        ? !/^(?:const|let|var|function|class|async|import|export|type|interface|enum|declare|abstract|namespace|else|catch|finally|extends|implements|of|in|as|from)$/.test(text)
        : /^[([!+]$/.test(text) && (!prev || prev.text === ';' || prev.text === '}'));
    });

    const common = /\bmodule\s*\.\s*exports\s*=\s*(?:\{([^{}]*)\}|([\w$]+))/.exec(bareJs(code));
    if (common) {
      hasMain = true;
      main = common[2] || '';
      (common[1] || '').match(/[\w$]+/g)?.forEach((name) => gives.add(name));
    }
    return { needs, gives, main, hasMain, declared, wanted, acts, marks: joined(declared, wanted, gives), hasExports: hasMain || gives.size > 0 };
  }

  const READERS = { page: readPage, style: readStyle, script: readScript };

  // Models save themselves some typing: "// ... rest of the code stays the same", "const LINES = [...]".
  // A function with nothing but "// ..." in it is only an example, though.
  function looksCut(code) {
    const says = /(?:\/\/|\/\*|<!--)[\s*.…]*(?:the |your |all )?(?:(?:rest|remaining|existing|previous|other)\b[^\n]{0,50}\b(?:code|unchanged|same|here|before|stays?|remains?|functions?|styles?|rules|imports|logic|components?|handlers?|markup|content)|(?:rest|remaining|existing|previous)\b[^\n]{0,50}\bexports)\b/i;
    const cuts = Array.from(code.matchAll(/(\S?)\s*(?:\/\/|\{?\/\*|<!--)[ *]*(?:\.{3}|…)[ *]*(?:\*\/\}?|-->)?[ \t]*(?:\n\s*(\S)|$)/g));
    return says.test(code) || cuts.some(([, before, after]) => !(before === '{' && after === '}'));
  }

  // A block as a file of a project
  function readFile(lang, code, above, given) {
    const role = ROLES[lang];
    if (!role) return null;
    const file = { role, marks: new Set(), ...(READERS[role] && READERS[role](code)), words: wordsIn(code), rows: rowsOf(code) };
    file.name = given || nameInCode(code) || nameAbove(above, role, file);
    file.isFull = role === 'page' && /<html[\s>]|<!doctype\s+html/i.test(code);
    file.hasGaps = looksCut(code) || (role === 'style' && /\{\s*(?:\.{3}|…)\s*\}/.test(code));
    if (role === 'script') {
      const bare = bareJs(code);
      file.hasGaps = file.hasGaps || /(?:[=(,:?[)]|=>|\breturn)\s*(?:\[\s*(?:\.{3}|…)\s*\]|\{\s*(?:\.{3}|…)\s*\}|\(\s*(?:\.{3}|…)\s*\))|[\w$]\(\s*(?:\.{3}|…)\s*\)/.test(bare);
      file.isReact = looksLikeJsx(code);
      file.mounts = /\b(?:createRoot|hydrateRoot|ReactDOM\s*\.\s*render)\s*\(/.test(bare);
      file.canStart = !/<html[\s>]/.test(bare) && (file.isReact ? looksWhole(code, 'jsx') : looksLikeDomJs(code) || /\bconsole\s*\.\s*\w+\s*\(/.test(bare));
    }
    return file;
  }

  // What a stylesheet is about: the classes, ids and tags in it. "inUse" are those that a page or its
  // scripts contain. "words" are all words in those, which can also have the start of a class name:
  // 'panel-' + theme
  function aboutOf(file, words) {
    const all = [...file.names, ...file.tags];
    const isThere = (name) => /^(?:html|body)$/.test(name) || words.has(name) || Array.from(name.matchAll(/[-_]+/g)).some(({ 0: dash, index }) => index && words.has(name.slice(0, index + dash.length)));
    return { all, inUse: all.filter(isThere) };
  }
  function suits(file, words) {
    const { all, inUse } = aboutOf(file, words);
    return file.isGlobal || inUse.length >= all.length * 0.3;
  }

  // Whether a file only repeats lines of a longer one. One that imports something else doesn't. A
  // rule for styles with a single new line is a change already.
  function isQuoteOf(file, whole) {
    const imports = ({ needs = [] }) => needs.filter((need) => need.local).map(({ path }) => path);
    return file.code.length < whole.code.length * 0.7 && share(file.rows, whole.rows) >= (file.role === 'style' ? 1 : 0.8) && imports(file).every((path) => imports(whole).includes(path));
  }

  // Whether a script is without the component, or without everything else, that others get from an
  // older version of it. Then it's only a few lines to change there.
  function lacksExports(file, old) {
    if (file.role !== 'script' || old.role !== 'script') return false;
    if (old.hasMain) return !file.hasMain && !(old.main && file.declared.has(old.main));
    return old.hasExports && !file.hasExports && ![...old.gives].some((name) => file.declared.has(name));
  }

  // Whether a file is a new version of an older one, not just a piece of it or something else
  function replaces(file, old) {
    if (file.role !== old.role || file.hasGaps || (old.isFull && !file.isFull)) return false;
    const isNamed = Boolean(file.name && old.name);
    if (isNamed && !isSameFile(file.name, old.name)) return false;
    if (isQuoteOf(file, old) || lacksExports(file, old)) return false;
    const kept = share(old.marks, file.marks);
    if (isNamed) return kept >= 0.35 || file.code.length >= old.code.length * 0.6;
    if (old.hasExports) {
      // Files of one project can look alike without their names, like a circle.js and a square.js.
      const offers = ({ gives, main }) => new Set([...gives, main].filter(Boolean));
      const isOther = file.answer === old.answer && !(old.main && file.main === old.main);
      return !isOther && kept >= 0.5 && share(offers(old), offers(file)) >= 0.6;
    }
    const alike = share(old.rows, file.rows);
    return kept >= 0.6 && (old.role === 'style' || alike >= (old.marks.size > 1 ? 0.4 : 0.6));
  }

  // Whether a script only passes on what's in other files, like most that are called index.ts
  const passesOn = (file) => file.role === 'script' && file.hasExports && file.needs.length > 0 && !file.declared.size && !file.acts;

  // More lines for such a file go behind the old ones, and the two are complete. Returns nothing if
  // the file is a new version already, with most of the names that the old one has to offer. In
  // doubt it isn't: a missing name can break the program, and one too many does no harm.
  function addTo(old, file) {
    const offers = ({ gives, hasMain, needs }) => new Set([...gives, ...(hasMain ? ['default'] : []), ...needs.filter(({ names }) => names[0] === '*').map(({ path }) => `* from ${path}`)].filter((name) => name !== '*'));
    if (replaces(file, old) && share(offers(old), offers(file)) > 0.5) return '';
    const isKnown = (line) => /^(?:import|export)\b.*['"];?$/.test(line) && old.rows.has(line);
    const more = file.code.split('\n').filter((line) => !isKnown(line.trim()) && !looksCut(line)).join('\n').trim();
    const isNew = share(offers(readScript(more)), offers(old)) === 0;
    return more && isNew ? `${old.code.trimEnd()}\n${more}` : '';
  }

  // Whether a file is only a part of a longer one, like the lines that an explanation quotes
  function isPartOf(file, whole) {
    if (file.code.length > whole.code.length * 0.7) return false;
    if (whole.role === 'page' && whole.has[file.role]) {
      const rows = [...file.rows];
      return rows.filter((row) => whole.code.includes(row)).length >= rows.length * 0.8 ||
        (file.answer === whole.answer && !file.name && share(file.names || file.declared, whole.words) >= 0.8);
    }
    if (file.role !== whole.role) return false;
    if (isQuoteOf(file, whole)) return true;
    if (file.isFull || (file.hasExports && !file.hasGaps)) return false;
    if (file.name && whole.name) return pathMatch(file.name, whole.name) > 0 && !replaces(file, whole);
    return !file.name && share(file.marks, whole.marks) >= 0.8;
  }

  // Whether a later file changes something in an older one without being a complete version of it
  function changes(file, old) {
    if (file.role !== old.role) return false; // App.css is no new App.jsx
    const isSame = file.name && old.name ? pathMatch(file.name, old.name) > 0 : share(file.declared || file.names || file.marks, old.words) >= 0.8;
    return isSame && !Array.from(file.rows).every((row) => old.code.includes(row));
  }

  // Code for a server, a build tool or a test. It can't be a part of what the preview shows.
  const isForPreview = ({ name, code }) =>
    !/(?:^|\/)(?:[\w.-]+\.(?:config|test|spec|stories|d)|setupTests)\.\w+$/.test(name) &&
    !/\b(?:require\s*\(\s*|from\s+|import\s+)['"](?:node:[\w/]+|express|fs|path|os|https?|net|child_process|cors|mongoose|dotenv|body-parser|vite|vitest|jest|webpack|@vitejs\/[\w-]+|@testing-library\/[\w-]+)['"]/.test(code);

  // Whether a script has to be compiled or linked before a browser can run it
  const needsLinking = (file, way) => file.lang !== 'js' || file.isReact || file.needs.some((need) => need.local && !need.fetched) || (way !== 'module' && /^\s*(?:import\b[^(.]|export\b)/m.test(bareJs(file.code)));

  // The blocks of a chat as files, with a mark on those that are only a part of another block.
  // Drafts from the thinking aren't files.
  function readFiles(blocks) {
    const files = blocks.flatMap(({ file, code, lang, title, answer = 0, isThought }, at) => (file && !isThought ? [{ ...file, at, code, lang, title, answer }] : []));
    // An answer with a page or an app of its own brings its own files. One without can be about
    // files from an earlier answer.
    const complete = new Set(files.filter((file) => file.isFull || (file.isReact && file.canStart && !file.hasGaps)).map(({ answer }) => answer));
    files.forEach((file) => {
      const isWanted = files.some((page) => page.answer === file.answer && page.refs && page.refs.some((ref) => ref.path && ref.role === file.role));
      const wholes = files.filter((other) => other !== file && (other.answer === file.answer || (other.at < file.at && !complete.has(file.answer))) &&
        !(isWanted && other.role === 'page') && isPartOf(file, other));
      file.isPart = file.hasGaps || wholes.length > 0;
      // A few rules that change the looks of something from an earlier answer
      file.isExtra = file.isPart && file.role === 'style' && wholes.every((other) => other.answer !== file.answer && !isQuoteOf(file, other));
    });
    // A few lines that change a script from an earlier answer. Without a name, they can be known by
    // importing something without doing anything with it.
    const known = new Map(); // the scripts so far, by the last part of their names
    files.filter(({ role }) => role === 'script').forEach((file) => {
      const last = file.name.split('/').pop().toLowerCase().replace(/\.\w+$/, '');
      const [older] = file.name ? (known.get(last) || []).filter((other) => other.answer < file.answer && isSameFile(file.name, other.name)).slice(-1) : [];
      file.isChange = older ? lacksExports(file, older) && (!file.canStart || !file.declared.size || share(file.declared, older.declared) > 0)
        : file.answer > 0 && !file.name && !file.hasExports && !file.canStart && !file.acts && file.needs.some((need) => need.local);
      if (file.name) known.set(last, [...(known.get(last) || []), file]);
    });
    // A new component that such lines put into an older one is a part of that, too. And so is a bit of
    // HTML, if the scripts next to it also look for things that are in an older page.
    const pieces = files.filter((file) => file.isChange);
    const isPut = (file) => pieces.some((other) => other.answer === file.answer && other.words.has(file.main));
    const isAdded = (file) => files.some((script) => script.role === 'script' && script.answer === file.answer && [...script.wanted].some((name) => !file.marks.has(name) &&
      files.some((page) => page.role === 'page' && page.answer < file.answer && page.marks.has(name))));
    files.forEach((file) => { file.isPart = file.isPart || file.isChange || Boolean(file.main && isPut(file)) || (file.role === 'page' && !file.isFull && isAdded(file)); });
    return files;
  }

  // Finds the files that belong together: a page with its styles and scripts, or scripts that
  // import each other. A later answer often sends only the file it changed. That gives a new
  // project with the other files as they were.
  function findProjects(files) {
    if (!files.some((file) => file.role === 'style' || (file.refs || file.needs || []).length)) return [];

    // An answer can show several versions or examples, each with its own set of files.
    const startsOver = (file, other) => !file.isPart && !other.isPart &&
      (replaces(file, other) || (file.role === 'page' && other.role === 'page' && !(file.name && other.name)));
    const sets = [];
    for (const file of files) {
      const set = sets[sets.length - 1];
      if (!set || set[0].answer !== file.answer || set.some((other) => startsOver(file, other))) sets.push([file]);
      else set.push(file);
    }

    const found = [];
    let latest = []; // the newest version of every project
    for (const own of sets) {
      const { answer } = own[0];
      // A new version without a name goes by the name that the file had.
      const known = latest.flatMap((project) => project.files);
      own.filter((file) => !file.name && !file.isPart).forEach((file) => {
        const [old] = known.filter((one) => replaces(file, one) && !own.some((other) => other.name === one.name)).sort((a, b) => share(b.rows, file.rows) - share(a.rows, file.rows));
        if (old) file.name = old.name;
      });
      const made = [];
      const around = {
        own,
        beside: files.filter((file) => file.answer === answer && !own.includes(file)),
        before: files.filter((file) => file.at < own[0].at && file.answer !== answer).reverse(),
        isTaken: (file) => made.some((project) => project.files.some(({ at }) => at === file.at)),
      };
      const fileAt = (project, at) => project.files.find((file) => file.at === at);
      const add = (project, base) => {
        if (project.files.length < 2 || !project.files.some(({ at }) => own.some((file) => file.at === at))) return;
        made.push(project);
        latest = [project, ...latest.filter((other) => other !== base)];
      };
      // The project that a page or a script continues. The name alone isn't enough: every answer has an index.html.
      const baseOf = (file) => latest.find((project) => !made.includes(project) && project.files.some((old) => replaces(file, old) && share(old.marks, file.marks) >= 0.35));

      // Pages first. Pages that link to each other are one project.
      const isLinked = (a, b) => [[a, b], [b, a]].some(([from, to]) => to.name && from.links.some((path) => pathMatch(path, to.name)));
      let pages = own.filter((file) => file.role === 'page' && !file.isPart);
      while (pages.length) {
        const base = baseOf(pages[0]);
        const old = base ? base.pages.map(({ at }) => fileAt(base, at)) : [];
        const group = [pages[0]];
        for (const page of group) group.push(...pages.filter((other) => !group.includes(other) && [page, ...old].some((one) => isLinked(one, other))));
        pages = pages.filter((page) => !group.includes(page));
        const kept = old.map((page) => group.find((file) => replaces(file, page)) || page);
        add(assemble({ pages: [...new Set([...kept, ...group])] }, base, around), base);
      }

      // Then scripts that import others or come with styles, if nothing else in the set uses them. A
      // new version of something further down in an older project isn't where a project starts. And a
      // script that looks for things in an older page needs that page.
      const hasIt = (list, name) => list.some((file) => file.role === 'page' && file.marks.has(name));
      const isForOlder = (file) => !file.isReact && [...file.wanted].some((name) => hasIt(around.before, name) && !hasIt(own, name));
      const starts = own.filter((file) => file.role === 'script' && file.canStart && !file.isPart && isForPreview(file) && !around.isTaken(file) && !isForOlder(file))
        .map((file) => ({ file, base: baseOf(file) }))
        .filter(({ file, base }) => !base || (base.start !== undefined && replaces(file, fileAt(base, base.start))))
        .map(({ file, base }) => ({ project: assemble({ start: file }, base, around), base }));
      starts.filter(({ project }) => !starts.some((other) => other.project !== project && fileAt(other.project, project.start)))
        .forEach(({ project, base }) => add(project, base));

      // Last, projects from earlier answers that get a new version of one of their files, or more styles.
      for (const base of latest.filter((project) => !made.includes(project))) {
        // Styles for what's in the project, unless the answer has a program of its own
        const isMore = (file) => {
          if (file.role !== 'style' || (file.isPart && !file.isExtra) || !base.files.some((old) => old.role === 'style')) return false;
          const { all, inUse } = aboutOf(file, joined(...base.files.map(({ words }) => words)));
          return inUse.length >= all.length * 0.5 && !made.some((project) => project.files.every(({ at }) => at >= own[0].at));
        };
        const isNews = (file) => !around.isTaken(file) && (base.files.some((old) => replaces(file, old)) || isMore(file));
        if (!own.some(isNews)) continue;
        add(assemble(base.pages.length ? { pages: base.pages.map(({ at }) => fileAt(base, at)) } : { start: fileAt(base, base.start) }, base, around), base);
      }
      found.push(...made);
    }

    // An answer can end with the file that brings the others together. Or it has a finished version
    // of what this one starts with, and the two share the other files: then this was a draft.
    return found.filter((project) => !found.some((other) => {
      if (other === project || other.answer !== project.answer || project.start === undefined || other.start === project.start) return false;
      const start = project.files.find(({ at }) => at === project.start);
      const isShared = ({ at }) => project.files.some((file) => file.at === at);
      return other.files.some((file) => file.at === start.at || (file.at > start.at && file.name === start.name && replaces(file, start) && other.files.some(isShared)));
    }));
  }

  // The file in a pool that has the name a path asks for
  function byName(pool, path, role, by) {
    const matches = pool.filter((file) => file.role === role && file.name && !(by && file.at === by.at)).map((file) => ({ file, match: pathMatch(path, file.name) }));
    const best = Math.max(1, ...matches.map(({ match }) => match));
    const close = matches.filter(({ match }) => match === best).map(({ file }) => file);
    return close.find((file) => !file.isPart) || close[0];
  }

  // Puts together one project from its pages, or from the script it starts with. It looks for the
  // other files in its own set, then beside that in the same answer, then in "base", which is the
  // project as it was before, and then in all earlier answers.
  function assemble({ pages = [], start = null }, base, { own, beside, before, isTaken }) {
    const old = base ? base.files : [];
    const completed = (file) => {
      if (!passesOn(file)) return file;
      const known = old.filter(passesOn);
      const before = file.name ? byName(known.filter((one) => isSameFile(one.name, file.name)), file.name, 'script', file) : known.length === 1 && known[0];
      const code = before && addTo(before, file);
      return code ? { ...file, ...readFile(file.lang, code, [], file.name || before.name), code, isPart: false } : file;
    };
    own = own.map(completed);
    beside = beside.map(completed);
    // Lines to change in a script that the project already has can't be put in. It stays as it was.
    const isLeftOut = (file) => file.name && old.some((one) => one.at !== file.at && isSameFile(one.name, file.name) && lacksExports(file, one));
    const news = [own, beside].map((list) => list.filter((file) => !isLeftOut(file)));
    // All words in the scripts as they are now, to see what the styles are about
    const scriptWords = joined(...[...own, ...old.filter((file) => !own.some((one) => replaces(one, file)))].filter(({ role }) => role === 'script').map(({ words }) => words));
    const used = new Map(); // the files so far, by their place in the chat
    const uses = {}; // for every path that was asked for, the files that came
    const links = {}; // for every file with imports, what those lead to
    const styles = []; // the imported ones, in order
    const missing = [];

    function use(file, name, note = '') {
      if (used.has(file.at)) return file.at;
      used.set(file.at, { ...file, name: file.name || name, note });
      if (file.role === 'style' && file.needs.length) {
        links[file.at] = {};
        for (const need of file.needs) {
          const other = findFile(need, file);
          if (other) links[file.at][need.path] = use(other, shortPath(need.path));
        }
      }
      return file.at;
    }

    /* ---- files that a page asks for ---- */

    const olderFor = (path) => (base && base.uses[path] ? base.uses[path].map((at) => old.find((file) => file.at === at)) : []);

    // Chooses between a file as it was and what an answer brings. A new version replaces it, a few
    // more styles are added to it, and a piece of a script is left out. "words" are those of the page.
    function renew(older, fresh, words) {
      const news = fresh.filter((file) => !older.some((old) => isQuoteOf(file, old)));
      if (!older.length || !news.length) return older.length ? older : fresh;
      const first = older.filter((file) => file.note !== 'added');
      if (first.length > 1) return older.map((old) => news.find((file) => replaces(file, old)) || old);
      const [was] = first;
      if (was.role === 'style') {
        // It's a new version if the old one was mostly about something else, or if it has rules for
        // the same things and looks complete. In doubt, these are a few more rules.
        const { all, inUse } = aboutOf(was, words);
        const looksComplete = (file) => share(was.sets, file.sets) >= 0.5 || (file.marks.size > 2 && file.code.length >= was.code.length * 0.8);
        const isWhole = (file) => !file.hasGaps && (!inUse.length ? replaces(file, was) || all.length > 0
          : inUse.length < all.length * 0.5 || (share(new Set(inUse), joined(file.names, file.tags)) >= 0.8 && looksComplete(file)));
        const whole = news.find(isWhole);
        return whole ? [whole, ...news.filter((file) => file !== whole)] : [...older, ...news];
      }
      // How much of the page a script deals with
      const reach = (file) => Array.from(file.marks).filter((name) => words.has(name)).length;
      const whole = news.find((file) => replaces(file, was)) || news.find((file) => !file.hasGaps && reach(file) >= Math.max(1, reach(was) * 0.6));
      return whole ? [whole] : older;
    }

    function place(path, list, name) {
      const already = new Set(used.keys());
      const isImported = (file) => used.has(file.at) && !already.has(file.at); // by another one in the list
      uses[path] = list.flatMap((file, i) => (isImported(file) ? [] : [use(file, name, !i ? '' : file.answer === list[0].answer ? `part ${i + 1}` : 'added')]));
      return uses[path];
    }

    // The scripts that none of the others import, those that draw something first
    function topsOf(scripts) {
      const isImported = (file) => scripts.some((other) => other !== file && other.needs.some((need) => need.local && findFile(need, other)?.at === file.at));
      return scripts.filter((file) => file.canStart && !isImported(file)).sort((a, b) => b.mounts - a.mounts || b.isReact - a.isReact);
    }

    // What there is for a page that asks for a file by a name that no block has
    function spare(role, page, older) {
      const isAsked = (file) => file.name && [...own, ...old].some((other) => (other.refs || other.needs || []).some((ref) => ref.path && pathMatch(ref.path, file.name)));
      const isFree = (file) => file.role === role && (!file.isPart || (file.isExtra && older.length > 0)) &&
        !used.has(file.at) && !isTaken(file) && !isAsked(file) && (role !== 'script' || isForPreview(file));
      const pool = [own, beside].map((list) => list.filter(isFree)).find((list) => list.length) || [];
      if (pool.length < 2) return pool;
      if (role === 'style') {
        const words = joined(page.words, ...own.filter((file) => file.role === 'script').map((file) => file.words));
        // Another take on the same rules is an alternative, not a part.
        return pool.filter((file) => suits(file, words)).filter((file, i, list) => !list.slice(0, i).some((other) => share(file.marks, other.marks) >= 0.5));
      }
      if (pool.some((file) => file.hasExports || file.needs.some((need) => need.local))) return topsOf(pool).slice(0, 1);
      // An answer that goes step by step has one script in several blocks. One that does its work
      // alone needs none of the others.
      const largest = pool.reduce((most, file) => (file.code.length > most.code.length ? file : most));
      const leansOn = (file) => [...file.declared].some((name) => largest.words.has(name) && !largest.declared.has(name));
      return largest.acts && !pool.some((file) => file !== largest && leansOn(file)) ? [largest] : pool;
    }

    function fillPage(page) {
      use(page, 'index.html');
      const places = page.refs.map(() => []); // for each link to a file, what goes there
      const loose = { style: [], script: [] }; // what the page forgot to link to
      const words = joined(page.words, scriptWords);
      for (const role of ['style', 'script']) {
        const open = [];
        page.refs.forEach(({ role: wanted, path }, i) => {
          if (wanted !== role || !path) return;
          const named = byName(own, path, role) || byName(beside, path, role);
          if (uses[path]) places[i] = uses[path]; // another page has it too
          else if (named) places[i] = place(path, renew(olderFor(path), [named], words), shortPath(path));
          else open.push(i);
        });
        if (open.length) {
          const extra = spare(role, page, open.flatMap((i) => olderFor(page.refs[i].path)));
          open.forEach((i, k) => {
            const { path } = page.refs[i];
            const list = [...renew(olderFor(path), open.length === 1 ? extra : extra.slice(k, k + 1), words)];
            // Every program has a script.js, so an earlier one has to be about this page.
            const isAbout = (file) => (role === 'style' ? suits(file, words) : !file.wanted.size || share(file.wanted, page.marks) >= 0.5);
            if (!list.length) list.push(...[byName(old, path, role), byName(before, path, role)].filter((file) => file && isAbout(file)).slice(0, 1));
            if (list.length) places[i] = place(path, list, shortPath(path));
            else missing.push({ path, by: page.at });
          });
        } else if (!page.has[role] && !page.refs.some((ref) => ref.role === role && (ref.path || ref.way === 'inline'))) {
          const belongs = (file) => (role === 'style' ? suits(file, words) : !needsLinking(file) &&
            (share(file.wanted, page.marks) >= 0.5 || share(page.calls, file.declared) > 0 || (!file.wanted.size && looksLikeDomJs(file.code) && !page.mount)));
          const older = olderFor(`(${role})`);
          const extra = spare(role, page, older);
          loose[role] = place(`(${role})`, renew(older, extra.some(belongs) ? extra : [], words), role === 'style' ? 'style.css' : 'script.js');
        }
      }

      // The scripts that have to go through the module runner
      const begins = [];
      page.refs.forEach((ref, i) => {
        if (ref.way === 'inline') {
          // Blank lines in front keep its line numbers right.
          const file = { ...readScript(ref.code), role: 'script', lang: 'js', at: `${page.at}.${i}`, name: page.name || 'index.html', words: page.words, code: '\n'.repeat(ref.line - 1) + ref.code, isInline: true };
          used.set(file.at, file);
          follow(file);
          begins.push(file.at);
        } else if (ref.role === 'script' && ref.way !== 'babel') {
          const linked = places[i].map((at) => used.get(at)).filter((file) => needsLinking(file, ref.way));
          linked.forEach(follow);
          if (linked.length) begins.push(...places[i]);
        }
      });

      // An empty box, and no script for it: that's for the script that nothing else imports.
      let app;
      if (page.mount && !page.has.script && !begins.length && !loose.script.length && !places.some((list, i) => list.length && page.refs[i].role === 'script')) {
        const before = base && old.find((file) => file.at === base.app);
        app = before ? own.find((file) => replaces(file, before)) || before
          : topsOf(own.filter((file) => file.role === 'script' && !file.isPart && isForPreview(file) && !isTaken(file)))[0];
        if (app) begins.push(startWith(app));
      }
      return { at: page.at, places, loose, begins, app: app && app.at };
    }

    /* ---- files that a script or a stylesheet imports ---- */

    function findFile(need, by) {
      const role = roleOfPath(need.path);
      const last = shortPath(need.path).split('/').pop().replace(ENDINGS[role], '').toLowerCase();
      const names = need.names.filter((name) => name !== 'default' && name !== '*');
      const has = (file, name) => file.gives.has(name) || (!file.hasExports && file.declared.has(name));
      const isGood = (file) => (!need.names.includes('default') || file.hasMain || !file.hasExports || names.length > 0) &&
        names.every((name) => has(file, name) || file.main === name || file.gives.has('*'));
      const says = (file) => Array.from(file.words).some((word) => word.toLowerCase() === last);
      // Whether another import already asks for this file by its name
      const isAsked = (file) => file.name && own.some((other) => (other.needs || []).some((one) => one.path !== need.path && pathMatch(one.path, file.name)));

      for (const pool of [...news, old, before]) {
        const named = byName(pool, need.path, role, by);
        // Styles from an older answer have to be about this, too.
        if (named && (role === 'script' ? isGood(named) && !named.hasGaps : role !== 'style' || pool !== before || suits(named, by.words))) return named;
        if (role === 'script') {
          const others = pool.filter((file) => file.role === role && file.at !== by.at && !isAsked(file));
          const main = others.find((file) => file.main && (file.main.toLowerCase() === last || file.main === need.as));
          if (main) return main;
          // One that has the right names, best if it says its own, like a circle.js with "circle" in it
          const [able] = others.filter((file) => names.length && names.every((name) => has(file, name)))
            .sort((a, b) => says(b) - says(a) || used.has(a.at) - used.has(b.at) || a.at - b.at);
          if (able) return able;
        } else if (pool !== before) {
          // The one with the most in common, or else the next one in the chat
          const fit = (file) => (file.names ? share(file.names, by.words) : 0);
          const [free] = pool.filter((file) => file.role === role && !file.name && file.at !== by.at && !used.has(file.at))
            .sort((a, b) => a.isPart - b.isPart || fit(b) - fit(a) || (b.at > by.at) - (a.at > by.at) || a.at - b.at);
          if (free) return free;
        }
      }
      return byName([...news.flat(), ...old, ...(role === 'style' ? [] : before)], need.path, role, by) ||
        news.flat().find((file) => file.role === role && role === 'script' && file.at !== by.at && !names.length && file.hasExports && !file.main && !isAsked(file) && says(file));
    }

    // The stylesheets behind an import: the file it names, and the rules that later answers add to it
    function findSheets(need, by) {
      const older = byName(old.filter((file) => file.note !== 'added'), need.path, 'style', by);
      if (!older) return [findFile(need, by)].filter(Boolean);
      const isNew = (file) => file.role === 'style' && (!file.isPart || file.isExtra) && !used.has(file.at) &&
        (file.name ? isSameFile(file.name, older.name) : replaces(file, older) || suits(file, scriptWords));
      const added = old.filter((file) => file.note === 'added' && isSameFile(file.name, older.name));
      return renew([older, ...added], news.map((list) => list.filter(isNew)).find((list) => list.length) || [], scriptWords);
    }

    function connect(file, need, target, added = []) {
      const path = shortPath(need.path);
      const ending = target.isReact && target.lang === 'js' ? 'jsx' : target.lang;
      use(target, target.role !== 'script' || ENDINGS.script.test(path) ? path : `${path}.${ending}`);
      added.forEach((one) => use(one, path, 'added'));
      links[file.at][need.path] = target.at;
      if (target.role === 'script') follow(target);
      if (target.role === 'style' && !styles.includes(target.at)) styles.push(target.at, ...added.map(({ at }) => at));
    }

    function follow(file) {
      if (links[file.at]) return;
      links[file.at] = {};
      const open = [];
      for (const need of file.needs) {
        // Some setups allow "components/Board" without the "./".
        const isPath = need.local || (/^[^@].*\//.test(need.path) && byName(own, need.path, roleOfPath(need.path), file));
        if (!isPath || need.fetched) continue;
        const [target, ...added] = roleOfPath(need.path) === 'style' ? findSheets(need, file) : [findFile(need, file)];
        if (target) connect(file, need, target, added);
        else if (!need.typeOnly) open.push(need);
      }
      // One import without a file, and one file without an import: they belong together.
      if (open.length === 1 && roleOfPath(open[0].path) === 'script') {
        const isNeeded = (other) => own.some((third) => third.needs && third !== other && third.needs.some((need) => need.local && findFile(need, third)?.at === other.at));
        const free = own.filter((other) => other.role === 'script' && !other.isPart && !other.name && other.hasExports && other !== file && !used.has(other.at) && !isNeeded(other));
        if (free.length === 1) return connect(file, open[0], free[0]);
      }
      missing.push(...open.map(({ path }) => ({ path, by: file.at })));
    }

    function startWith(file) {
      const isApp = file.isReact && !file.needs.some((need) => need.local && pathMatch(need.path, 'App'));
      use(file, `${file.main || (isApp ? 'App' : 'main')}.${file.isReact && file.lang === 'js' ? 'jsx' : file.lang}`);
      follow(file);
      return file.at;
    }

    const done = pages.map(fillPage);
    if (start) {
      startWith(start);
      // An index.ts that only passes on what's in the project is a part of it, even if nothing asks for it.
      if (used.size > 1) [...own, ...old].filter((file) => passesOn(file) && !file.isPart).forEach((file) => {
        const there = [...used.values()];
        const targets = file.needs.map((need) => need.local && byName(there, need.path, 'script', file));
        if (!targets.every(Boolean) || there.some(({ at, name }) => at === file.at || name === file.name)) return;
        use(file, `index.${file.lang}`);
        links[file.at] = Object.fromEntries(file.needs.map(({ path }, i) => [path, targets[i].at]));
      });
      // Styles that nothing imports: the ones every project has, and if there are no others, all that suit it
      const isModule = (file) => /\.module\.\w+$/.test(file.name);
      const isBase = (file) => /(?:^|\/)(?:index|main|app|globals?|styles?|base|reset)\.\w+$/i.test(file.name);
      const words = joined(...Array.from(used.values(), (file) => file.words));
      const isEnough = /<style\b/.test(start.code) || styles.some((at) => !isModule(used.get(at)));
      const older = own.includes(start) && /<style\b/.test(start.code) ? [] : olderFor('(style)');
      const extra = own.filter((file) => file.role === 'style' && (!file.isPart || (file.isExtra && older.length > 0)) && !used.has(file.at) && !isTaken(file) && !isModule(file) &&
        (isBase(file) || (!isEnough && suits(file, words))));
      styles.unshift(...place('(style)', renew(older, extra, words), 'style.css'));
    }

    const fetched = {}; // data that scripts load while they run
    for (const file of [...used.values()]) {
      for (const need of (file.needs || []).filter((one) => one.fetched)) {
        const target = findFile(need, file);
        if (target) fetched[need.path] = use(target, shortPath(need.path));
      }
    }

    const all = [...used.values()];
    const isIndex = ({ at }) => /(?:^|\/)index\.\w+$/i.test(used.get(at).name);
    return {
      files: all.filter((file) => !file.isInline).sort((a, b) => a.at - b.at),
      inline: all.filter((file) => file.isInline),
      pages: done.sort((a, b) => isIndex(b) - isIndex(a)),
      start: start ? start.at : undefined,
      app: done.map((page) => page.app).find((at) => at !== undefined),
      links, styles, uses, fetched,
      missing: missing.filter(({ by }) => !done.some((page) => page.at === by && page.app !== undefined)),
      answer: own[0].answer,
      newest: Math.max(...own.map((file) => file.at).filter((at) => used.has(at)), -1),
    };
  }

  /* -------------------------------------------------- messages */

  // A message to paste back to Venice: the error, and the lines of code it points at.
  function errorReport({ title, lang, code, files }, errors) {
    // What stopped the code says more than what it logged on the way.
    const error = errors.find((text) => /^(?:Uncaught|Unhandled|Syntax error|\w*Error:)/.test(text)) || errors[0];
    const place = /\bline (\d+)(?: of (.+))?|\((\d+):\d+\)/.exec(error);
    const line = place ? Number(place[1] || place[3]) : 0;
    const name = files ? (/^Syntax error in (.+?): /.exec(error) || [])[1] || (place && place[2]) : '';
    const file = files && files.find((one) => fullName(one) === name);
    const lines = (file ? file.code : files ? '' : code).split('\n');
    const what = files ? `your project "${title}" (${files.map(fullName).join(', ')})` : `your code "${title}" (${lang}, ${lines.length} lines)`;
    const parts = [`I ran ${what} and got this error:`, `\`\`\`\n${error}\n\`\`\``];
    if (line >= 1 && line <= lines.length && (file || !files)) {
      const from = Math.max(1, line - 3);
      const to = Math.min(lines.length, line + 2);
      const around = lines.slice(from - 1, to).map((text, i) => {
        const number = from + i;
        return `${number === line ? '>' : ' '} ${String(number).padStart(String(to).length)} | ${text.slice(0, 200)}`.trimEnd();
      });
      const hint = /^(?:Uncaught )?Syntax ?error/i.test(error) ? ', but the mistake can be just before it' : '';
      parts.push(`It points at line ${line}${file ? ` of ${name}` : ''}${hint}:`, `\`\`\`\n${around.join('\n')}\n\`\`\``);
    }
    // With its name above it, a file that comes back alone finds its place in the project again.
    parts.push(files
      ? 'Please fix it. Send me every file you change again, complete and with its file name above the code.'
      : 'Please fix it and send me the complete code again.');
    return parts.join('\n\n');
  }

  const fullName = ({ name, note }) => (note ? `${name} (${note})` : name);

  // Code between two lines of ```, or of more marks if the code has such lines itself
  function fenced(label, code) {
    const fence = '`'.repeat(Math.max(3, ...(code.match(/`{3,}/g) || []).map((marks) => marks.length + 1)));
    return `${fence}${label}\n${code}\n${fence}`;
  }

  // All files of a project as text, in the form that chats understand
  const projectText = (files) => files.map((file) => `${fullName(file)}\n${fenced(file.lang, file.code)}`).join('\n\n');

  // How the list names a project: by its page, by a heading in its scripts, or by its main file
  function projectTitle({ files, pages, start }) {
    const entry = files.find(({ at }) => at === (pages.length ? pages[0].at : start));
    const isTelling = (title) => title && !/[=;(){}<>"'`]|^(?:document|index|untitled.*|react app|vite\b.*|webpack\b.*|my app|app|main|import .*)$|\.\w{2,4}$/i.test(title);
    const headings = files.map(({ code }) => ((/<h[12]\b[^>]*>\s*([^<{}]{3,60})/i.exec(code) || [])[1] || '').replace(/\s+/g, ' ').replace(/[\s,:–-]+$/, ''));
    // A page without a title or headings: the first words on it
    const text = pages.length ? entry.code.replace(/<!--[^]*?-->|<(script|style|title)\b[^]*?<\/\1\s*>/gi, '').replace(/<[^>]*>/g, '\n').split('\n').map((line) => line.trim()).find((line) => /[^\W\d]{2}/.test(line)) : '';
    return [entry.title, ...headings, (text || '').slice(0, 40)].find(isTelling) || entry.main || (files.some(({ main }) => main === 'App') ? 'App' : entry.name);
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

  // Where something went wrong, if that's in the code being previewed: "line 3", or in a project
  // "line 3 of app.js". A page with its files put in keeps a list of which line came from where.
  function placeOf(source, line) {
    const { names = [], lines = [] } = window.__vcsFiles || {};
    const snippet = /\bsnippet(\d*)\.\w+$/.exec(source);
    if (snippet) return `line ${line}${names[snippet[1]] ? ` of ${names[snippet[1]]}` : ''}`;
    if (!/^about:srcdoc$/.test(source)) return '';
    const part = lines.find(([from, to]) => line >= from && line <= to);
    return part ? `line ${line - part[0] + part[3]} of ${names[part[2]]}` : `line ${line}`;
  }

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
        const place = frame && placeOf(frame[3], Number(frame[4]));
        if (!place) continue;
        const name = (frame[1] || frame[2] || '').replace(/^async\*/, '').replace(/<$/, '').split('/').pop().replace(/^_default$/, '');
        places.push(`\n    at ${name ? `${name}, ` : ''}${place}`);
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
    const place = /\n {4}at .*line \d+/.test(text) ? '' : placeOf(event.filename, event.lineno);
    return place ? `${text}\n    at ${place}` : text;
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
      if (!window.__vcsPrint) {
        send({ type: 'console', ...batch });
        return;
      }
      window.__vcsPrint(batch.lines, batch.skipped);
      const errors = batch.lines.filter(([level]) => level === 'error');
      if (errors.length) send({ type: 'errors', lines: errors });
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

  // The snippet, or one file of a project, as sourceTag() stored it.
  function readSource(id = '') {
    return document.getElementById(`__vcs_source${id}`).textContent.replace(/^\n/, '').replace(/<\\(?=\/script|!--)/gi, '<');
  }

  // Runs the snippet through a script element: no eval, and line numbers match the code.
  function runSnippet(before, after) {
    const script = document.createElement('script');
    script.text = `${before}${readSource()}\n${after}\n//# sourceURL=snippet.js`;
    document.body.append(script);
  }

  /* -------------------------------------------------- a brake for code that never stops */

  // Runs inside the preview frame. The loops and functions there call __vcsBrake() now and then.
  // When the code has been busy for five seconds without giving anything else a turn, it asks
  // whether to go on. In Firefox a busy preview holds up the whole Venice tab until then.
  function installBrake() {
    const PATIENCE = 5000;
    const clock = performance.now.bind(performance);
    const turns = new MessageChannel();
    let hadTurn = true; // whether anything else got a turn since the last look at the clock
    let last = 0; // when that was
    let busy = 0;
    let limit = PATIENCE;
    let stopped = null; // the error, once the answer was no

    turns.port1.onmessage = () => { hadTurn = true; };

    // Waiting for an answer in a pop-up doesn't count as being busy.
    const [, ask] = ['alert', 'confirm', 'prompt'].map((name) => {
      const native = window[name].bind(window);
      window[name] = (...args) => {
        try { return native(...args); } finally { last = clock(); }
      };
      return window[name];
    });

    window.__vcsSkip = 0; // checks to let pass until the next look
    window.__vcsBrake = () => {
      window.__vcsSkip = 0;
      const now = clock();
      const gap = now - last;
      last = now;
      if (hadTurn) {
        hadTurn = false;
        stopped = null;
        busy = 0;
        limit = PATIENCE;
        turns.port2.postMessage(0);
        return;
      }
      if (!stopped) {
        busy += Math.min(gap, 1000); // a longer gap means the phone was asleep
        if (busy < limit) {
          window.__vcsSkip = gap > 20 ? 0 : 100;
          return;
        }
        const goOn = ask(`This preview has been busy for ${Math.round(busy / 1000)} seconds without a break. It may be stuck in an endless loop.\n\nKeep it running?`);
        hadTurn = false; // Firefox lets messages through while the question is open
        turns.port2.postMessage(0);
        if (goOn) {
          busy = 0;
          limit *= 2;
          return;
        }
        stopped = new Error('Stopped, because this code kept running without a break. Look for a loop that never ends.');
      }
      throw stopped;
    };
  }

  // Adds a check to every loop and function, so code that never stops can be interrupted.
  // Nothing moves to another line, so line numbers in errors stay right.
  function addBrakes(code) {
    const CHECK = '__vcsSkip--<1&&__vcsBrake()';
    // Code for a worker runs somewhere else, where the check doesn't exist.
    if (/\bWorker\b/.test(code)) return code;
    const parts = splitJs(code);
    if (parts.unclosed) return code;

    const edits = [];
    // The word that a bracket belongs to: "while" in while (…), "for" in for await (…)
    const headOf = (bracket) => {
      let head = bracket.prev;
      if (head && head.text === 'await' && head.prev && head.prev.text === 'for') head = head.prev;
      return head && head.type === 'word' && !(head.prev && head.prev.text === '.') ? head.text : '';
    };
    const classes = []; // for every class whose body is still to come, the bracket around it

    parts.forEach((part, i) => {
      const { text, at, prev, inside } = part;
      if (part.type === 'word') {
        if (prev && prev.text === '.') return; // a property, like in a.class
        if (text === 'class') classes.push(inside);
        if ((text === 'of' || text === 'in') && inside && !inside.each && prev !== inside) inside.each = part;
        return;
      }
      if (part.type !== 'mark') return;
      if (text === ';' && inside) (inside.stops = inside.stops || []).push(part);
      if (/[)\]}]/.test(text) && !part.open) edits.broken = true;
      if (text === ')' && part.open) {
        const head = headOf(part.open);
        if (head === 'while') edits.push([part.open.at + 1, `${CHECK},`]);
        if (head === 'for') {
          const { stops = [], each } = part.open;
          if (stops.length === 2) edits.push([stops[0].at + 1, stops[1].prev === stops[0] ? `${CHECK},true` : `${CHECK},`]);
          else if (each) edits.push([each.at + 2, `(${CHECK},`], [at, ')']);
        }
      }
      if (text !== '{') return;
      if (classes.includes(inside)) {
        classes.length = classes.lastIndexOf(inside);
        return;
      }
      const isBody = prev && (prev.text === '=>' ||
        (prev.text === ')' && prev.open && !/^(?:if|for|while|switch|with|catch)$/.test(headOf(prev.open))));
      if (!isBody) return;
      let next = i + 1;
      while (/^(?:space|comment)$/.test(parts[next].type)) next += 1;
      if (parts[next].type !== 'string') edits.push([at + 1, `${CHECK};`]); // 'use strict' has to stay first
    });
    if (edits.broken) return code; // so that the browser's complaint is about the code itself

    let out = '';
    let done = 0;
    for (const [at, text] of edits.sort((a, b) => a[0] - b[0])) {
      out += code.slice(done, at) + text;
      done = at;
    }
    return out + code.slice(done);
  }

  // The same for the scripts inside an HTML page
  function addBrakesToHtml(html) {
    return html.replace(/(<script\b([^>]*)>)([^]*?)(?=<\/script)/gi, (all, tag, attrs, code) => {
      const isJs = !/\ssrc\s*=/i.test(attrs) && !/\stype\s*=\s*["']?(?!["'\s>]|module\b|(?:text|application)\/(?:java|ecma)script\b)/i.test(attrs);
      return isJs ? tag + addBrakes(code) : all;
    });
  }

  /* -------------------------------------------------- module runner */

  // Runs inside the preview frame: compiles a React snippet or the scripts of a project, links
  // them to each other and starts them.
  //   files   [{ id, name, lang, role, links }]: links says which file an import leads to
  //   start   the ids of the scripts to start with
  //   react   whether they use React
  //   hasPage whether the project brings its own HTML
  function moduleRunner({ files, start, react, hasPage }, readSource, addBrakes) {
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
    const isProject = files.length > 1 || hasPage;
    const what = isProject ? 'project' : 'snippet';
    const byId = Object.fromEntries(files.map((file) => [file.id, file]));

    function showProblem(title, detail) {
      if (document.getElementById('__vcs_problem')) return;
      const box = document.createElement('div');
      box.id = '__vcs_problem';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'margin:16px;padding:12px 14px;border:1px solid #fca5a5;border-radius:8px;background:#fef2f2;color:#7f1d1d;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:left';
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
      const place = /\bsnippet(\d*)\.jsx:(\d+)/.exec((error && error.stack) || '');
      if (!place) return text;
      return `${text}\n(line ${place[2]}${isProject ? ` of ${byId[place[1]].name}` : ''})`;
    }

    function showCrash(error, hint) {
      if (error && error.vcsMissing) showProblem(`This ${what} can't run in a preview`, explain(error));
      else showProblem('This code hit an error while running', explain(error) + (hint || ''));
    }

    const { React, ReactDOM, Babel } = window;
    if (!Babel || (react && !(React && ReactDOM))) {
      const reason = `${react ? 'React or Babel' : 'Babel'} could not be downloaded from unpkg.com. Check your connection, or whether an ad blocker is blocking that site.`;
      showProblem("This preview couldn't load", reason);
      console.warn(reason); // not an error, because the code can't help it
      return;
    }

    /* ---- draw React's errors in the preview instead of leaving it blank ---- */

    let mounted = false;
    let missingProps = false;

    if (react) {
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

      // Newer code relies on a few things from React 19: <Theme value="dark"> without .Provider,
      // components that get their ref like any other prop, and use(), which reads a context or
      // waits for a promise.
      const { createElement } = React;
      const isContext = (type) => Boolean(type) && type.$$typeof === Symbol.for('react.context');
      const withRef = new WeakMap();
      const adapt = (type, props) => {
        if (isContext(type) && 'value' in props) return type.Provider;
        if (typeof type !== 'function' || !props.ref || (type.prototype && type.prototype.isReactComponent)) return type;
        if (!withRef.has(type)) withRef.set(type, React.forwardRef((given, ref) => type({ ...given, ref })));
        return withRef.get(type);
      };
      React.createElement = (type, props, ...children) => createElement(props ? adapt(type, props) : type, props, ...children);
      React.use = React.use || ((source) => {
        if (isContext(source)) return React.useContext(source);
        if (!source.status) {
          source.status = 'pending';
          source.then((value) => Object.assign(source, { status: 'fulfilled', value }), (reason) => Object.assign(source, { status: 'rejected', reason }));
        }
        if (source.status === 'fulfilled') return source.value;
        throw source.status === 'rejected' ? source.reason : source;
      });
    }

    /* ---- what imports lead to ---- */

    const modules = {}; // the compiled scripts, by id
    const pending = new Set(); // those whose turn is still to come
    let outside = {}; // modules that the browser loaded from the internet

    // Stands in for something the preview doesn't have. Harmless unless the code uses it.
    function unavailable(message) {
      const stop = () => { throw Object.assign(new Error(message), { vcsMissing: true }); };
      return new Proxy(function () {}, { get: stop, apply: stop, construct: stop });
    }

    const asModule = (value, names) => ({ ...names, __esModule: true, default: value });

    // What a script gets for an import. "wants" are the names it asks for.
    function load(from, by) {
      const wants = by.wants[from] || [];
      if (from in by.links) return loadFile(byId[by.links[from]], wants, by);

      const library = react && { react: React, 'react-dom': ReactDOM, 'react-dom/client': ReactDOM }[from];
      if (library) {
        const given = asModule(library, library);
        wants.filter((name) => name !== '*' && !(name in given)).forEach((name) => {
          given[name] = unavailable(`This ${what} needs "${name}", which isn't in React ${React.version}, the version previews use.`);
        });
        return given;
      }
      if (outside[from]) return asModule(outside[from].default, outside[from]);
      if (/\.(?:css|s[ac]ss|less)$/.test(from)) return asModule({});
      if (/\.(?:svg|png|jpe?g|gif|webp|avif)$/.test(from)) return asModule('');
      if (/\/(?:reportWebVitals|serviceWorker\w*)$/.test(from)) return asModule(() => {}); // extras of Create React App

      const message = /^(?:\.|\/|[@~]\/)/.test(from)
        ? `This ${what} needs "${from}", and no code block in this chat fits that name.`
        : `This ${what} needs the "${from}" package, which previews can't load.`;
      return new Proxy({}, { get: (_, name) => (name === '__esModule' ? true : unavailable(message)) });
    }

    function loadFile(file, wants, by) {
      if (file.role === 'style') return asModule(file.classes || {}, file.classes);
      if (file.role === 'image') return asModule(`data:image/svg+xml,${encodeURIComponent(readSource(file.id))}`);
      if (file.role === 'data') {
        let value;
        try { value = JSON.parse(readSource(file.id)); } catch (error) { throw new Error(`${file.name} isn't valid JSON: ${error.message}`); }
        return asModule(value, Array.isArray(value) ? {} : value);
      }
      const module = modules[file.id];
      if (!pending.has(module)) run(module); // in a circle of imports, its turn comes later
      const given = module.exports;
      if (given.__esModule && module.isDone) wants.filter((name) => name !== '*' && !(name in given)).forEach((name) => offerInstead(name, given, file, by));
      return given;
    }

    // Models mix up "import Board" and "import { Board }". If it's clear what was meant, use that
    // and mention it. Otherwise say what's wrong when the code gets there.
    function offerInstead(name, given, file, by) {
      const names = Object.keys(given).filter((key) => key !== 'default');
      const main = given.default;
      let other = '';
      if (name === 'default') other = names.find((key) => file.name.replace(/^.*\//, '').startsWith(`${key}.`)) || (names.length === 1 ? names[0] : '');
      else if (main && (main.name === name || (main.type && main.type.name === name))) other = 'default';
      const says = (key) => (key === 'default' ? 'a default export' : `"${key}"`);
      let isSaid = false;
      Object.defineProperty(given, name, {
        configurable: true,
        get() {
          if (!other) throw new Error(`${by.name} asks ${file.name} for ${says(name)}, but that file doesn't export it.`);
          if (!isSaid) console.warn(`${by.name} asks ${file.name} for ${says(name)}, but that file has ${says(other)}. The preview uses that instead.`);
          isSaid = true;
          return given[other];
        },
      });
    }

    /* ---- compile ---- */

    // Babel plugin for what its own module plugin doesn't do. Notes in "info" what it finds.
    const adaptModule = (file, info) => ({ types: t }) => {
      const api = (name) => t.memberExpression(t.identifier('__vcs'), t.identifier(name));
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
          const outer = refs.filter((ref) => !ref.findParent((p) => p === path));
          found.push({
            name: id.name,
            exported: exported || outer.some((ref) => ref.parentPath.isExportSpecifier()),
            used: outer.some((ref) => {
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

      const isOutermost = (path) => !path.getFunctionParent();

      return {
        visitor: {
          Program(path) {
            Object.assign(info, { wants: {}, mounts: false, waits: false, fallback: pickFallback(path) });
            path.get('body').forEach((statement) => {
              const { source, specifiers = [] } = statement.node;
              if (source) {
                const names = specifiers.map((s) => (t.isImportSpecifier(s) ? nameOf(s.imported) : t.isExportSpecifier(s) ? nameOf(s.local) : t.isImportDefaultSpecifier(s) ? 'default' : '*'));
                info.wants[source.value] = [...(info.wants[source.value] || []), ...names];
              }
              // Markup written on its own, with no component around it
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
              (name === 'render' && callee.object && callee.object.name === 'ReactDOM')) info.mounts = true;
            // import('./Late') leads to a file of the project too
            const [from] = path.node.arguments;
            if (callee.type === 'Import' && t.isStringLiteral(from) && from.value in file.links) path.get('callee').replaceWith(api('later'));
          },
          MetaProperty(path) {
            if (path.node.meta.name === 'import') path.replaceWith(api('meta'));
          },
          AwaitExpression(path) {
            if (isOutermost(path)) info.waits = true;
          },
          ForOfStatement(path) {
            if (path.node.await && isOutermost(path)) info.waits = true;
          },
        },
      };
    };

    function compile(file) {
      const where = (error) => (error.loc ? error.loc.line * 10000 + error.loc.column : 0);
      const source = readSource(file.id);
      let furthest = null;
      // Models often put TypeScript in blocks labelled jsx, so fall back to it when plain JSX won't
      // parse. In a .ts file, <T> isn't a tag.
      for (const dialect of { tsx: ['tsx'], ts: ['ts', 'tsx'] }[file.lang] || [null, 'tsx', 'flow']) {
        const presets = [['react', { runtime: 'classic' }]]; // Babel applies presets last to first
        if (/^ts/.test(dialect)) presets.push(['typescript', { isTSX: dialect === 'tsx', allExtensions: true, allowDeclareFields: true }]);
        if (dialect === 'flow') presets.push('flow');
        const info = {};
        try {
          const { code } = Babel.transform(source, {
            filename: `snippet.${dialect || 'jsx'}`,
            plugins: [adaptModule(file, info), ['transform-modules-commonjs', { strictMode: false, allowTopLevelThis: true }]],
            presets: dialect === 'ts' ? presets.slice(1) : presets,
            retainLines: true, // keeps line numbers in errors matching the code
          });
          return { ...file, ...info, code: addBrakes ? addBrakes(code) : code, exports: {} };
        } catch (error) {
          if (!furthest || where(error) > where(furthest)) furthest = error;
        }
      }
      throw furthest;
    }

    const scripts = files.filter((file) => file.role === 'script');
    for (const file of scripts) {
      try {
        modules[file.id] = compile(file);
      } catch (error) {
        const reason = String(error.message).replace(/^\/?snippet\.[jt]sx?: /, '');
        showProblem(SYNTAX_ERROR, isProject ? `${file.name}: ${reason}` : reason);
        console.error(`Syntax error${isProject ? ` in ${file.name}` : ''}: ${reason.split('\n')[0]}`);
        return;
      }
    }

    // Snippets often use hooks without importing them. These are parameters of an outer function,
    // so code that does declare its own useState or React still works.
    const hooks = react ? Object.keys(React).filter((name) => /^[A-Za-z]+$/.test(name) && name !== 'version') : [];
    window.__vcsDefine = (id, body) => { modules[id].body = body; };

    // Script elements rather than eval, so previews keep working if Venice ever blocks eval.
    for (const file of scripts) {
      const module = modules[file.id];
      const script = document.createElement('script');
      script.text = `__vcsDefine(${JSON.stringify(String(file.id))},function(__vcs,require,module,exports,process,React,ReactDOM,createRoot,createPortal,${hooks.join(',')}){return (${module.waits ? 'async ' : ''}function(){${module.code}
;__vcs.fallback=${module.fallback};})()});
//# sourceURL=snippet${file.id}.jsx`;
      const onRefused = (event) => {
        showProblem(SYNTAX_ERROR, (isProject ? `${file.name}: ` : '') + event.message.replace(/^Uncaught SyntaxError: (?:Failed to execute .*?: )?/, ''));
      };
      window.addEventListener('error', onRefused);
      document.body.append(script);
      window.removeEventListener('error', onRefused);
      if (!module.body) return;
    }

    /* ---- run ---- */

    function run(module) {
      if (module.vcs) return module.result;
      module.vcs = {
        markup: [],
        fallback: null,
        later: (from) => Promise.resolve().then(() => load(from, module)),
        meta: { url: location.href, env: { MODE: 'development', DEV: true, PROD: false, SSR: false, BASE_URL: '/' } },
      };
      const environment = window.process || { env: { NODE_ENV: 'development' } };
      module.result = module.body(module.vcs, (from) => load(from, module), module, module.exports, environment,
        React, ReactDOM, react && ReactDOM.createRoot, react && ReactDOM.createPortal, ...hooks.map((name) => React[name]));
      module.isDone = true;
      return module.result;
    }

    function fail(error) {
      if (react || (error && error.vcsMissing)) showCrash(error);
      console.error(error);
    }

    // Every script comes after the ones it imports, as in a browser.
    function inOrder(ids, seen = new Set()) {
      return ids.flatMap((id) => {
        if (seen.has(id) || !modules[id]) return [];
        seen.add(id);
        const { wants, links } = modules[id];
        return [...inOrder(Object.keys(wants).filter((from) => from in links).map((from) => links[from]), seen), modules[id]];
      });
    }

    function runAll([module, ...rest]) {
      if (!module) return finish();
      pending.delete(module);
      try {
        const result = run(module);
        if (module.waits) return result.then(() => runAll(rest)).catch(fail);
      } catch (error) {
        return fail(error);
      }
      return runAll(rest);
    }

    // Shows the component, if the code doesn't do that itself
    function finish() {
      if (!react || mounted || scripts.some((file) => modules[file.id].mounts)) return;
      const { exports, vcs } = modules[start[start.length - 1]];
      const isComponent = (value) => typeof value === 'function' || Boolean(value && value.$$typeof && !React.isValidElement(value));
      const given = exports.__esModule ? exports.default : exports;
      const main = isComponent(given) || React.isValidElement(given) ? given : null;
      let view = null;
      if (!main && !(vcs.fallback && vcs.fallback.name === 'App') && vcs.markup.length) {
        view = React.createElement(React.Fragment, null, ...vcs.markup);
      } else if (React.isValidElement(main)) {
        view = main;
      } else if (main || vcs.fallback) {
        const component = main || vcs.fallback;
        missingProps = typeof component === 'function' && component.length > 0;
        view = React.createElement(component);
      }
      if (view) {
        const box = document.getElementById('root') || document.getElementById('app') || document.body.appendChild(document.createElement('div'));
        ReactDOM.createRoot(box).render(view);
      } else if (!hasPage) showProblem('Nothing to show', `This ${what} ran, but it doesn't contain a component to display.`);
    }

    // Modules from the internet have to be there first. The page loads those and then calls this.
    window.__vcsStart = (given) => {
      outside = given;
      const order = inOrder(start);
      order.forEach((module) => pending.add(module));
      runAll(order);
    };
  }

  /* -------------------------------------------------- doc builders */

  const CONSOLE_TOOLS = [placeOf, formatLog, formatCrash, wrapConsole].join('\n');

  // Its own source is stored as a string, so it takes up a single line and the line numbers
  // of an HTML page stay right. With every "<" escaped, nothing in it can end the tag early.
  const CONSOLE_SHIM = (() => {
    const js = `(() => {${CONSOLE_TOOLS}\n${installBrake}\n${captureConsole}\ninstallBrake();\ncaptureConsole();})();\n//# sourceURL=venice-sandbox.js`;
    const text = JSON.stringify(js).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    return `<script>{const s=document.createElement('script');s.text=${text};document.documentElement.append(s);s.remove()}<\/script>`;
  })();

  // Snippets go in as inert text, which keeps them readable in saved files. Only the two
  // sequences that could upset a script tag are escaped, and readSource() undoes that.
  function sourceTag(code, id = '') {
    return `<script type="text/plain" id="__vcs_source${id}">\n${code.replace(/<(?=\/script|!--)/gi, '<\\')}\n<\/script>`;
  }

  // Without this, a browser that opens a saved page from the phone's storage guesses, and shows Â© for ©.
  const charset = (html) => (/<meta\b[^>]*charset/i.test(html) ? '' : '<meta charset="utf-8">');

  const PLAIN_STYLE = '<style>html,body{margin:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}</style>';

  function frameDoc(head, body, withShim) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${withShim ? CONSOLE_SHIM : ''}${head}</head><body>${body}</body></html>`;
  }

  // A value for use inside a script tag
  const inScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

  // Everything that a preview with modules needs: their sources, the module runner, and the start
  function moduleTags({ files, start, react, hasPage }, withShim) {
    const brakes = withShim ? `(() => {${splitJs}\n${addBrakes}\nreturn addBrakes;})()` : 'null';
    const facts = { files: files.map(({ id, name, lang, role, links, classes }) => ({ id, name, lang, role, links, classes })), start, react, hasPage };
    // Modules from the internet can only be loaded by the browser itself.
    const outside = [...new Set(files.flatMap((file) => file.outside || []))];
    const load = outside.map((from, i) => `import * as m${i} from ${inScript(from)};\n`).join('');
    const failed = `console.warn('A module from the internet could not be loaded: ${outside.join(', ')}')`.replace(/"/g, '&quot;');
    return `${react ? REACT_CDN : ''}${BABEL_CDN}${files.map((file) => sourceTag(file.code, file.id)).join('\n')}
<script>
(${moduleRunner})(${inScript(facts)}, ${readSource}, ${brakes});
${outside.length || hasPage ? '' : 'if (window.__vcsStart) __vcsStart({});\n'}//# sourceURL=venice-sandbox.js
<\/script>${outside.length || hasPage ? `
<script type="module"${outside.length ? ` onerror="${failed}"` : ''}>
${load}if (window.__vcsStart) __vcsStart({ ${outside.map((from, i) => `${inScript(from)}: m${i}`).join(', ')} });
<\/script>` : ''}`;
  }

  function injectIntoHead(html, extra) {
    if (!extra) return html;
    if (/<head(?:\s[^>]*)?>/i.test(html)) return html.replace(/<head(?:\s[^>]*)?>/i, (m) => m + extra);
    if (/<html(?:\s[^>]*)?>/i.test(html)) return html.replace(/<html(?:\s[^>]*)?>/i, (m) => `${m}<head>${extra}</head>`);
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
    const program = rewriteNodeCliImports(code);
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
  ${installBrake}
  installBrake();

  var told = 0;
  function showError(text) {
    writeOut(text + '\\n', '#ff9d9d');
    if (told >= 20) return; // the panel only needs the first few
    told += 1;
    try { parent.postMessage({ __vcs: 1, type: 'errors', lines: [['error', text]] }, '*'); } catch (e) {}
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
      if (!(err && err.__vcsExit)) showError(formatLog([err]));
    }
    if (!closed && !exited) input.focus();
  });

  wrapConsole(function (level, text) {
    if (level === 'clear') clearScreen();
    else if (level === 'error') showError(text);
    else writeOut(text + '\\n', { warn: '#ffd68a', info: '#93c5fd' }[level]);
  });
  var printError = console.error;
  console.error = function (e) {
    if (!(arguments.length === 1 && e && e.__vcsExit)) printError.apply(null, arguments);
  };

  window.addEventListener('error', function (e) {
    if (e.error && e.error.__vcsExit) { e.preventDefault(); return; }
    showError(formatCrash(e));
  });
  window.addEventListener('unhandledrejection', function (e) {
    if (e.reason && e.reason.__vcsExit) { e.preventDefault(); return; }
    showError('Unhandled rejection: ' + formatLog([e.reason]));
  });

  var mod = { exports: {} };
  req.main = mod;

  window.__vcsRun = function (userFn) {
    Promise.resolve()
      .then(function () { return userFn(mod.exports, req, mod, 'script.js', '/', proc); })
      .catch(function (err) {
        if (err && err.__vcsExit) return;
        showError(formatLog([err]));
      });
  };
})();
//# sourceURL=venice-sandbox.js
<\/script>
${sourceTag(withShim ? addBrakes(program) : program)}
<script>
${readSource}
${runSnippet}
runSnippet('__vcsRun(async function (exports, require, module, __filename, __dirname, process) {', '});');
//# sourceURL=venice-sandbox.js
<\/script>
</body>
</html>`;
  }

  // The element that React code wants to draw in, if that's not #root
  const boxFor = (code) => (/\b(?:createRoot|hydrateRoot|render)\s*\([^;]*?getElementById\s*\(\s*['"]([\w-]+)['"]/.exec(code) || ['', 'root'])[1];

  // Gives the classes of a CSS module names of their own, so that two files can both have a .box
  function scopeClasses(css, id) {
    const classes = {};
    const text = css.replace(/\/\*[^]*?\*\/|[^{};]+(?=\{)/g, (part) => (/^\s*(?:\/\*|@)/.test(part) ? part
      : part.replace(/:global\(([^)]*)\)|\.(-?[A-Za-z_][\w-]*)/g, (all, free, name) => {
        if (free !== undefined) return free;
        classes[name] = `${name}__${id}`;
        return `.${classes[name]}`;
      })));
    return { text, classes };
  }

  // Rules that a later answer added belong to the stylesheet that has the same name.
  const sheetOf = (file, all) => (file.role === 'style' && file.note === 'added' && all.find((one) => one.role === 'style' && one.note !== 'added' && isSameFile(one.name, file.name))) || file;

  // Runs in the preview: hands scripts the data files of their project when they fetch them.
  function serveFiles(files) {
    const { fetch } = window;
    window.fetch = (address, ...rest) => {
      const text = files[String(address).replace(/[?#].*$/, '')];
      return text === undefined ? fetch(address, ...rest) : Promise.resolve(new Response(text));
    };
  }

  // Runs in the preview: a link to another page of the project opens that page. The panel does
  // that, or in a saved file the page itself, which then has the others in it.
  function followLinks(pages, saved) {
    const self = document.currentScript.outerHTML;
    const open = (event, path) => {
      const page = pages[String(path).replace(/[?#].*$/, '')];
      if (page === undefined || event.defaultPrevented) return;
      event.preventDefault();
      if (saved) location.href = URL.createObjectURL(new Blob([saved[page].replace('<head>', () => `<head>${self}`)], { type: 'text/html;charset=utf-8' }));
      else parent.postMessage({ __vcs: 1, type: 'page', page }, '*');
    };
    window.addEventListener('click', (event) => {
      const link = event.target.closest && event.target.closest('a[href]');
      if (link) open(event, link.getAttribute('href'));
    });
    window.addEventListener('submit', (event) => open(event, event.target.getAttribute('action')));
  }

  // A line for the log about files that a page asks for in vain
  function missingNote(paths) {
    const names = [...new Set(paths.map(shortPath))];
    return names.length ? `<script>console.warn(${inScript(`Not in this chat: ${names.join(', ')}. The page runs without ${names.length > 1 ? 'them' : 'it'}.`)})<\/script>` : '';
  }

  // The scripts of a project for the module runner: those it starts with, and all that they import
  function modulesOf(project, start, entry) {
    const all = [...project.files, ...project.inline];
    const idOf = (at) => all.findIndex((file) => file.at === at);
    const linksOf = (at) => project.links[at] || {};
    const chosen = [];
    const choose = (at) => {
      if (chosen.includes(at)) return;
      chosen.push(at);
      if (all[idOf(at)].role === 'script') Object.values(linksOf(at)).forEach(choose);
    };
    start.forEach(choose);

    // Names that the page itself says where to find
    const mapped = entry && /<script\b[^>]*\btype\s*=\s*["']?importmap[^>]*>([^]*?)<\/script/i.exec(entry.code);
    let known = [];
    try { known = Object.keys(JSON.parse(mapped[1]).imports); } catch { /* there are none */ }
    const isKnown = (path) => known.some((name) => (name.endsWith('/') ? path.startsWith(name) : path === name));

    return chosen.map((at) => {
      const file = all[idOf(at)];
      const { name, role, lang, isReact, needs = [] } = file;
      const id = idOf(at);
      let { code } = file;
      if (role === 'script' && !file.hasExports) {
        // Helpers that an answer shows without exporting them
        const asked = chosen.flatMap((by) => (all[idOf(by)].needs || []).filter(({ path }) => linksOf(by)[path] === at).flatMap(({ names }) => names));
        const own = [...new Set(asked)].filter((one) => file.declared.has(one));
        if (own.length) code += `\nexport { ${own.join(', ')} };`;
      }
      return {
        id, role, code,
        name: fullName(file),
        lang: isReact && lang === 'ts' ? 'tsx' : lang,
        react: isReact,
        links: Object.fromEntries(Object.entries(linksOf(at)).map(([path, to]) => [path, idOf(to)])),
        outside: needs.map(({ path }) => path).filter((path) => /^https:\/\//.test(path) || isKnown(path)),
        ...(/\.module\.\w+$/.test(name) && { classes: scopeClasses(all.filter((one) => sheetOf(one, all) === file).map((one) => one.code).join('\n'), id).classes }),
      };
    });
  }

  // Joins pieces of text into a page. Each piece is [text, number of the file it's from, its first
  // line there]. Notes which line of the page is which line of a file, for the errors. A piece with
  // the number -1 only marks a place.
  function joinPieces(pieces) {
    const lines = [];
    let doc = '';
    let line = 1;
    let mark = 0;
    for (const [text, id, from] of pieces) {
      const end = line + text.split('\n').length - 1;
      if (id === -1) mark = doc.length;
      else if (id !== undefined) lines.push([line, end, id, from]);
      line = end;
      doc += text;
    }
    return { doc, lines, mark };
  }

  // Puts the files of a project into one page. "shown" is for projects with several pages.
  function buildProjectDoc(project, withShim, shown = 0, isInside = false) {
    const all = [...project.files, ...project.inline];
    const idOf = (at) => all.findIndex((file) => file.at === at);
    const fileAt = (at) => all[idOf(at)];
    const page = project.pages[shown];
    const entry = page && fileAt(page.at);
    const text = all.map(({ code }) => code).join('\n');

    const isPlain = !page && !needsLinking(fileAt(project.start), 'here');
    const start = page ? page.begins : isPlain ? [] : [project.start];
    const modules = modulesOf(project, start, entry);
    const react = modules.some((file) => file.react);
    const scripts = isPlain ? [fileAt(project.start)] : modules.filter(({ role }) => role === 'script');
    const prints = !page && !react && !scripts.some(({ code }) => looksLikeDomJs(code)); // only to the console

    /* ---- the page, or an empty one ---- */

    const own = page ? (withShim ? addBrakesToHtml(entry.code) : entry.code)
      : prints ? '<pre id="__vc_out"></pre>'
        : `<div id="${react ? boxFor(text) : /#root|['"]root['"]/.test(text) ? 'root' : 'app'}"></div>`;
    const html = /<html[\s>]|<!doctype\s+html/i.test(own) ? own
      : `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${PLAIN_STYLE}</head><body>${own}</body></html>`;

    /* ---- what goes into it ---- */

    function cssOf(at, inside = []) {
      const file = fileAt(at);
      const css = /\.module\.\w+$/.test(file.name) ? scopeClasses(file.code, idOf(sheetOf(file, all).at)).text : file.code;
      return css.replace(CSS_IMPORT, (rule, path) => {
        const other = (project.links[at] || {})[path];
        return other === undefined || inside.includes(other) ? rule : cssOf(other, [...inside, at]);
      }).replace(/@import\s+["']tailwindcss["'];?/g, '@tailwind base; @tailwind components; @tailwind utilities;');
    }
    const needsTailwind = (css) => /@(?:tailwind|apply)\b/.test(css);
    const styleTag = (at) => {
      const css = cssOf(at);
      return [[`<style${needsTailwind(css) ? ' type="text/tailwindcss"' : ''}>\n`], [css.replace(/<(?=\/style)/gi, '<\\'), idOf(at), 1], ['\n</style>']];
    };
    const scriptTag = (at, attributes = '', isRaw = !withShim) => {
      const { code } = fileAt(at);
      return [[`<script${attributes}>\n`], [(isRaw ? code : addBrakes(code)).replace(/<(?=\/script|!--)/gi, '<\\'), idOf(at), 1], ['\n<\/script>']];
    };

    const edits = []; // places in the page, and what to put there
    const last = []; // what comes at the end of the page
    const refs = page ? readPage(html).refs : [];
    const waits = refs.some((ref, i) => ref.way === 'late' && page.places[i].length);
    refs.forEach((ref, i) => {
      const files = page.places[i];
      const put = (pieces) => edits.push({ at: ref.at, end: ref.end, pieces });
      if (ref.way === 'inline' || files.some((at) => start.includes(at))) put([]); // the module runner starts these
      else if (!ref.path && waits) {
        // Libraries that wait for the page have to stay ahead of the scripts that use them.
        last.push([`${ref.tag.replace(/\s(?:defer|async)(?:\s*=\s*(?:"[^"]*"|'[^']*'))?/gi, '')}<\/script>`]);
        put([]);
      } else if (!files.length) return; // not in this chat, so leave it as it is
      else if (ref.role === 'style') put(files.flatMap(styleTag));
      else if (ref.way === 'late') {
        last.push(...files.flatMap((at) => scriptTag(at)));
        put([]);
      } else if (ref.way === 'babel') {
        const attributes = ref.tag.slice(7, -1).replace(/\ssrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '');
        put(files.flatMap((at) => scriptTag(at, attributes, true)));
      } else put(files.flatMap((at) => scriptTag(at, ref.way === 'module' ? ' type="module"' : '')));
    });
    // With the files inside the page, a policy that only allows separate files would stop them.
    const policy = page && /<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy[^>]*>/i.exec(html);
    if (policy) edits.push({ at: policy.index, end: policy.index + policy[0].length, pieces: [] });

    last.push(...(page ? page.loose.script : isPlain ? [project.start] : []).flatMap((at) => scriptTag(at)));
    if (prints) last.unshift([`<script>\n(${consolePage})();\n<\/script>`]);
    if (modules.length) last.push([moduleTags({ files: modules, start: start.map(idOf), react, hasPage: Boolean(page) }, withShim)]);

    const styles = [...project.styles, ...(page ? page.loose.style : [])];
    const served = Object.fromEntries(Object.entries(project.fetched).map(([path, at]) => [path, fileAt(at).code]));
    const tailwind = (looksTailwind(text) || styles.some((at) => needsTailwind(cssOf(at)))) && !/cdn\.tailwindcss\.com/i.test(text);
    const head = [
      ['', -1], // the console tools go first
      [`${charset(html)}${Object.keys(served).length ? `<script>(${serveFiles})(${inScript(served)});<\/script>` : ''}${tailwind ? TAILWIND_CDN : ''}`],
    ];

    /* ---- where it goes ---- */

    const find = (pattern) => pattern.exec(html);
    const headTag = find(/<head(?:\s[^>]*)?>/i);
    const top = headTag || find(/<html(?:\s[^>]*)?>/i) || find(/<!doctype[^>]*>/i);
    const topAt = top.index + top[0].length;
    const headEnd = headTag ? html.toLowerCase().indexOf('</head', topAt) : -1;
    if (headEnd >= 0) edits.push({ at: topAt, end: topAt, pieces: head }, { at: headEnd, end: headEnd, pieces: styles.flatMap(styleTag) });
    else edits.push({ at: topAt, end: topAt, pieces: [...(headTag ? [] : [['<head>']]), ...head, ...styles.flatMap(styleTag), ...(headTag ? [] : [['</head>']])] });
    const bottom = ['</body', '</html'].map((tag) => html.toLowerCase().lastIndexOf(tag)).find((at) => at > 0) || html.length;
    edits.push({ at: bottom, end: bottom, pieces: last });

    const pieces = [];
    let done = 0;
    const keepUpTo = (end) => {
      if (end > done) pieces.push([html.slice(done, end), page ? idOf(page.at) : undefined, html.slice(0, done).split('\n').length]);
    };
    for (const { at, end, pieces: more } of edits.sort((a, b) => a.at - b.at)) {
      keepUpTo(at);
      pieces.push(...more);
      done = Math.max(done, end);
    }
    keepUpTo(html.length);
    const { doc, lines, mark } = joinPieces(pieces);

    /* ---- the tools ahead of it ---- */

    // Links to the other pages, the way the pages write them
    const paths = project.pages.flatMap(({ at }) => fileAt(at).links).map((path) => path.replace(/[?#].*$/, ''));
    const others = Object.fromEntries(paths.map((path) => [path, project.pages.findIndex(({ at }) => pathMatch(path, fileAt(at).name))]).filter(([, i]) => i >= 0));
    let tools = '';
    if (withShim || prints) {
      tools += `<script>window.__vcsFiles=${inScript({ names: all.map(fullName), lines })}<\/script>${CONSOLE_SHIM}`;
      if (page) tools += missingNote(project.missing.filter(({ by }) => by === page.at).map(({ path }) => path));
    }
    if (project.pages.length > 1 && !isInside) {
      const saved = withShim ? null : project.pages.map((_, i) => buildProjectDoc(project, false, i, true).replace(/<head(?:\s[^>]*)?>/i, '<head>'));
      tools += `<script>(${followLinks})(${inScript(others)}, ${inScript(saved)})<\/script>`;
    }
    return doc.slice(0, mark) + tools + doc.slice(mark);
  }

  function buildDoc(block, withShim, shown) {
    const { code, kind } = block;
    if (!kind) return null;
    if (kind === 'project') return buildProjectDoc(block, withShim, shown);
    // Saved files keep the code exactly as it was written.
    const script = withShim ? addBrakes : (js) => js;

    if (kind === 'html') {
      const page = withShim ? addBrakesToHtml(code) : code;
      const tw = looksTailwind(code) && !/cdn\.tailwindcss\.com/i.test(code) ? TAILWIND_CDN : '';
      const isFull = /<html[\s>]/i.test(code) || /<!doctype\s+html/i.test(code);
      const note = withShim ? missingNote(block.file.refs.map(({ path }) => path).filter(Boolean)) : '';
      if (isFull) return injectIntoHead(page, `${charset(page)}${withShim ? CONSOLE_SHIM : ''}${note}${tw}`);
      return frameDoc(
        `${note}${tw}${PLAIN_STYLE}`,
        page,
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
      const outside = block.file.needs.map(({ path }) => path).filter((path) => /^https:\/\//.test(path));
      const file = { id: '', name: '', lang: block.lang === 'ts' ? 'tsx' : block.lang, role: 'script', links: {}, code, outside };
      return frameDoc(`${tw}${PLAIN_STYLE}`, `<div id="${boxFor(code)}"></div>${moduleTags({ files: [file], start: [''], react: true, hasPage: false }, withShim)}`, withShim);
    }

    if (kind === 'js') {
      const targetId = /#root|['"]root['"]/.test(code) ? 'root' : 'app';
      return frameDoc(
        PLAIN_STYLE,
        `<div id="${targetId}"></div>${sourceTag(script(code))}\n<script>\n${readSource}\n${runSnippet}\nrunSnippet('', '');\n//# sourceURL=venice-sandbox.js\n<\/script>`,
        withShim
      );
    }

    if (kind === 'js-console') {
      // This page needs the console code even in a saved file: the output is all it shows.
      return frameDoc(
        '<style>html,body{margin:0;background:#0d0f15;color:#d6dcf0}pre{margin:0;padding:14px;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}</style>',
        `<pre id="__vc_out"></pre>${sourceTag(script(code))}\n<script>\n(${consolePage})();\n${readSource}\n${runSnippet}\nrunSnippet('__vcsRun(async function () {', '});');\n//# sourceURL=venice-sandbox.js\n<\/script>`,
        true
      );
    }

    if (kind === 'node-cli') {
      return buildNodeCliDoc(code, withShim);
    }

    return null;
  }

  /* -------------------------------------------------- links: a whole program in an address */

  // The page that opens them. It's app/ in the repository of this script.
  const PLAYER = 'https://keepromancing.github.io/venice-sandbox/app/';
  const MAX_SHARED = 200000; // letters of code
  const LONG_LINK = 2000; // Discord doesn't take longer messages

  // What goes into a link: an answer with all files of a program and their names. Read again, that
  // gives the same program. What was added to a file later goes into that file.
  function answerWith(item) {
    const files = [];
    for (const file of item.files || [{ lang: item.lang, code: item.code }]) {
      const whole = file.note && files.find((one) => one.role === file.role && isSameFile(one.name, file.name));
      if (whole) whole.code += `\n\n${file.code}`;
      else files.push({ ...file });
    }
    return files.map(({ name, lang, code }) => fenced(name ? `${lang}:${name}` : lang, code)).join('\n\n');
  }

  // Some chat apps cut long links off, so pack() needs only about 60% of the letters that the
  // compression in browsers would. It goes bit by bit. Seven guesses at the next bit, each from a
  // different look at what came before, count as much as they were right so far. The surer they are,
  // the less space the bit takes. They learn from TYPICAL_CODE first, so what every program has
  // takes next to nothing.
  //
  // NEVER CHANGE ANY OF THIS, down to TYPICAL_CODE. Links that people have sent would stop working.
  // Something better needs another mark at the end of its links. And it only uses arithmetic that
  // gives the same result in every browser, which Math.exp() and Math.log() don't.
  function makeGuesser() {
    const GUESSES = 7;
    const SLOTS = 1 << 18;

    // Chances as scores: 0 stands for a half, 12 for almost 1 and -12 for almost 0.
    const power = (x) => { // of e
      let sum = 1;
      for (let i = 24; i; i -= 1) sum = 1 + sum * x / 32 / i;
      for (let i = 0; i < 5; i += 1) sum *= sum;
      return sum;
    };
    const curve = Float64Array.from({ length: 6145 }, (_, i) => 1 / (1 + power(12 - i / 256)));
    const chanceOf = (score) => curve[Math.round((Math.max(-12, Math.min(12, score)) + 12) * 256)];
    const scores = new Float64Array(4096);
    for (let i = 0, at = 0; i < scores.length; i += 1) {
      while (curve[at] < (i + 0.5) / 4096) at += 1;
      scores[i] = at / 256 - 12;
    }

    // What each guess has learned: the chance of a 1 for everything it has seen, and how often it has
    const chances = Array.from({ length: GUESSES }, () => new Float32Array(SLOTS).fill(0.5));
    const times = Array.from({ length: GUESSES }, () => new Uint8Array(SLOTS));
    const slots = new Int32Array(GUESSES);
    const guesses = new Float64Array(GUESSES);
    // How much each guess counts, once by the bits before and once by the letter before
    const weights = [0, 1].map(() => new Float64Array(GUESSES * 256).fill(0.3));
    const totals = [0, 0];

    const text = [];
    const views = new Int32Array(GUESSES); // what the guesses look at, as numbers
    const places = new Int32Array(1 << 16); // where four letters like the last ones were before
    let bits = 1; // the bits of this letter so far, behind a 1
    let word = 0;
    let first = 0; // the first letter in this line
    let from = 0; // a place that went on like this one,
    let same = 0; // and for how many letters

    const back = (steps) => text[text.length - steps] || 0;
    const mix = (a, b) => Math.imul(a ^ b, 0x5bd1e995) + 0x1b873593 | 0;
    const rowOf = (way) => (way ? back(1) : bits) * GUESSES;
    const scoreAt = (i) => scores[Math.floor(chances[i][slots[i]] * 4096)];

    return {
      // The chance that the next bit is a 1, from 0 to 65536
      guess() {
        for (let i = 0; i < GUESSES - 1; i += 1) {
          slots[i] = Math.imul(views[i] + Math.imul(bits, 0x9e3779b1) ^ views[i] >>> 15, 0x2545f491) >>> 14;
          guesses[i] = times[i][slots[i]] ? scoreAt(i) : 0;
        }
        // The last one bets that the text goes on like it did before.
        const last = GUESSES - 1;
        const known = 31 - Math.clz32(bits);
        const next = text[from] | 256;
        if (next >> 8 - known !== bits) same = 0;
        slots[last] = same ? Math.min(same, 63) * 2 + (next >> 7 - known & 1) : 0;
        guesses[last] = !same ? 0 : times[last][slots[last]] ? scoreAt(last) : slots[last] % 2 ? 2 : -2;

        weights.forEach((weight, way) => {
          totals[way] = 0;
          for (let i = 0, row = rowOf(way); i < GUESSES; i += 1) totals[way] += guesses[i] * weight[row + i];
        });
        return Math.max(24, Math.min(65512, Math.round(chanceOf((totals[0] + totals[1]) / 2) * 65536)));
      },

      learn(bit) {
        weights.forEach((weight, way) => {
          const step = (bit - chanceOf(totals[way])) * 0.02;
          for (let i = 0, row = rowOf(way); i < GUESSES; i += 1) weight[row + i] += step * guesses[i];
        });
        for (let i = 0; i < GUESSES; i += 1) {
          const slot = slots[i];
          const count = times[i][slot];
          chances[i][slot] = Math.max(0.0002, Math.min(0.9998, chances[i][slot] + (bit - chances[i][slot]) / (count + 1.2)));
          if (count < 30) times[i][slot] = count + 1;
        }
        bits = bits * 2 + bit;
        if (bits < 256) return;

        const letter = bits - 256;
        bits = 1;
        same = same && text[from] === letter ? same + 1 : 0;
        from += 1;
        text.push(letter);
        word = letter > 127 || /\w/.test(String.fromCharCode(letter)) ? mix(word, letter) : 0;
        if (letter === 10) first = 0;
        else if (!first && letter !== 32) first = letter;
        for (let i = 1; i < 4; i += 1) views[i] = mix(views[i - 1], back(i) + i * 256);
        views[4] = mix(word, 77);
        views[5] = mix(first * 256 + letter, 99);
        const key = mix(mix(letter * 256 + back(2), back(3)), back(4)) >>> 16;
        if (!same && places[key]) {
          from = places[key];
          while (same < 40 && same < from && text[from - 1 - same] === back(same + 1)) same += 1;
          if (same < 4) same = 0;
        }
        places[key] = text.length;
      },
    };
  }

  function trainedGuesser() {
    const guesser = makeGuesser();
    for (const byte of new TextEncoder().encode(TYPICAL_CODE)) {
      for (let i = 7; i >= 0; i -= 1) {
        guesser.guess();
        guesser.learn(byte >> i & 1);
      }
    }
    return guesser;
  }

  // Every bit narrows a range of numbers down, to a large part of it if it was likely. The result is
  // a number in the last range. Leading digits that can't change any more are done.
  const split = (low, high, chance) => low + Math.floor((high - low) * chance / 65536);
  const checksum = (bytes) => bytes.reduce((sum, byte) => Math.imul(sum, 31) + byte & 65535, 7);

  function pack(text) {
    const bytes = Array.from(new TextEncoder().encode(text)).filter(Boolean);
    const check = checksum(bytes);
    const out = [check >> 8, check & 255];
    const guesser = trainedGuesser();
    let low = 0;
    let high = 0xffffffff;
    for (const byte of [...bytes, 0]) { // the 0 marks the end
      for (let i = 7; i >= 0; i -= 1) {
        const bit = byte >> i & 1;
        const middle = split(low, high, guesser.guess());
        if (bit) high = middle;
        else low = middle + 1;
        guesser.learn(bit);
        for (; low >>> 24 === high >>> 24; low = low << 8 >>> 0, high = (high << 8 | 255) >>> 0) out.push(low >>> 24);
      }
    }
    out.push((low >>> 24) + 1);
    // Letters that every app leaves alone. The 1 is the mark of this way to pack. It also keeps
    // the link from ending with a dash, which some apps leave out.
    return `${btoa(out.map((byte) => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}1`;
  }

  // The text that was packed, or null if some of it is missing or changed
  function unpack(packed) {
    const [, letters] = /^([\w-]{4,})1$/.exec(packed) || [];
    if (!letters || letters.length % 4 === 1) return null;
    const bytes = Array.from(atob(letters.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
    const guesser = trainedGuesser();
    const out = [];
    let at = 2;
    let low = 0;
    let high = 0xffffffff;
    let value = 0;
    const read = () => { value = (value << 8 | bytes[at]) >>> 0; at += 1; };
    for (let i = 0; i < 4; i += 1) read();
    for (;;) {
      let byte = 1;
      while (byte < 256) {
        const middle = split(low, high, guesser.guess());
        const bit = value <= middle ? 1 : 0;
        if (bit) high = middle;
        else low = middle + 1;
        guesser.learn(bit);
        byte = byte * 2 + bit;
        for (; low >>> 24 === high >>> 24; low = low << 8 >>> 0, high = (high << 8 | 255) >>> 0) read();
      }
      if (byte === 256) break;
      out.push(byte - 256);
      if (at > bytes.length + 3 || out.length > MAX_SHARED * 4) return null;
    }
    return checksum(out) === bytes[0] * 256 + bytes[1] ? new TextDecoder().decode(new Uint8Array(out)) : null;
  }

  // Only here to learn from. See above: it can't change any more.
  const TYPICAL_CODE = `\`\`\`html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Snake Game</title>
  <link rel="stylesheet" href="style.css">
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: #333;
    }

    .container {
      position: relative;
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
      width: 100%;
      max-width: 400px;
      text-align: center;
    }

    button:hover {
      transform: translateY(-2px);
    }

    @media (max-width: 600px) {
      .grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
        margin-bottom: 1rem;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Snake Game</h1>
    <canvas id="gameCanvas" width="400" height="400"></canvas>
    <div class="score">Score: <span id="score">0</span></div>
    <input type="text" id="input" placeholder="Add a new task...">
    <button id="startBtn" class="btn">Start Game</button>
  </div>
  <script src="script.js"></script>
  <script>
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    let score = 0;
    let gameOver = false;

    // Draw everything
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#4CAF50';
      ctx.fillRect(x * size, y * size, size - 1, size - 1);
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();
      requestAnimationFrame(draw);
    }

    for (let i = 0; i < snake.length; i++) {
      if (snake[i].x === head.x && snake[i].y === head.y) {
        return true;
      } else {
        speed += 0.5;
      }
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' && dx === 0) {
        e.preventDefault();
      }
    });

    document.querySelectorAll('.cell').forEach((cell, index) => {
      cell.addEventListener('click', () => {
        cell.classList.add('active');
        cell.classList.remove('hidden');
        cell.textContent = currentPlayer;
      });
    });

    const saved = JSON.parse(localStorage.getItem('todos')) || [];
    localStorage.setItem('todos', JSON.stringify(todos));
    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = \`<span>\${text}</span>\`;
    list.appendChild(item);
    setTimeout(() => {
      clearInterval(timer);
    }, 1000);
  </script>
</body>
</html>
\`\`\`

\`\`\`tsx:src/App.tsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Board } from "./components/Board";
import "./App.css";

type Player = "X" | "O";

interface Props {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

const SIZE = 20;

export default function App() {
  const [items, setItems] = useState<Item[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [count, setCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      setCount((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const handleClick = useCallback((index: number) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
    setItems(items.filter((item) => item.id !== id));
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    setItems([...items, { id: Date.now(), text: input, done: false }]);
    setInput("");
  }

  const remaining = useMemo(() => items.filter((item) => !item.done).length, [items]);
  const random = Math.floor(Math.random() * items.length);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <h1 className="text-2xl font-bold mb-4">Todo List</h1>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="What needs to be done?"
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg"
        />
      </form>
      {items.length === 0 ? (
        <p>No items yet.</p>
      ) : (
        <ul>
          {items.map((item, index) => (
            <li key={item.id} onClick={() => handleClick(index)}>
              {item.text}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setCount(count + 1)}
        disabled={!canUndo}
        aria-label={\`Cell \${index + 1}\`}
        style={styles.button}
      >
        Reset
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  button: {
    padding: "8px 16px",
    fontSize: 16,
    fontWeight: "bold",
    border: "1px solid #ccc",
    borderRadius: 8,
    backgroundColor: "#fff",
    cursor: "pointer",
    transition: "background 0.2s ease",
  },
};
\`\`\`

\`\`\`css:src/App.css
.button {
  display: inline-block;
  position: absolute;
  top: 50%;
  left: 50%;
  height: 100px;
  margin: 0 auto;
  border: none;
  border-radius: 8px;
  background-color: #f0f0f0;
  color: #fff;
  font-size: 1.2rem;
  font-weight: 600;
  line-height: 1.5;
  cursor: pointer;
  overflow: hidden;
  opacity: 0.5;
  z-index: 1;
  transition: all 0.3s ease;
  animation: fadeIn 0.5s ease-in-out;
}

.button:disabled {
  cursor: not-allowed;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
\`\`\`

\`\`\`js:src/index.js
import { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

createRoot(document.getElementById('root')).render(<App />);

export function getWinner(board) {
  try {
    const response = await fetch(url);
    const data = await response.json();
    console.log('Result:', data);
  } catch (error) {
    console.error(error);
  }
  switch (level) {
    case 'easy':
      return { winner: null, line };
    default:
      return null;
  }
}
\`\`\`

`;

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
  #btn-error { background: #3a1a20; border-color: #7f3640; color: #ffc2c2; }
  #btn-error:hover { background: #55242c; color: #fff; }
  #btn-close { margin-left: auto; }
  #btn-full svg { display: none; vertical-align: -2px; fill: none; stroke: currentColor; stroke-width: 1.8; }
  /* On a phone, everything has to fit into two rows. */
  @media (max-width: 768px) {
    .bar { column-gap: 4px; }
    .btn { padding: 4px 6px; }
    #btn-full { padding: 4px 9px; }
    #btn-full svg { display: inline; }
    #btn-full span { display: none; }
  }
  .notice {
    padding: 7px 10px; background: #2b2110; border-bottom: 1px solid #574218;
    color: #ffd68a; font-size: 12px; line-height: 1.4; flex: 0 0 auto;
  }
  #choice { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  #choice .btn { padding: 6px 10px; line-height: 1.4; text-decoration: none; }
  .body { position: relative; flex: 1 1 auto; min-height: 0; background: #fff; }
  iframe { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
  pre {
    position: absolute; inset: 0; margin: 0; padding: 12px; overflow: auto;
    background: #0d0f15; color: #d6dcf0; white-space: pre;
    font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .file {
    position: sticky; top: -12px; margin: 0 -12px 8px; padding: 7px 12px;
    background: #1d212e; color: #fff; font-weight: 600;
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
    <button class="btn" id="btn-share" title="Put the program into a link">Share</button>
    <button class="btn" id="btn-copy" title="Copy raw source">Copy</button>
    <button class="btn" id="btn-save" title="Download file">Save .html</button>
    <button class="btn" id="btn-full"><svg viewBox="0 0 16 16" width="12" height="12"><path/></svg><span></span></button>
    <button class="btn" id="btn-error" title="Copy the error and the lines around it, to paste back to Venice" hidden>Copy error</button>
    <button class="btn" id="btn-close" title="Close">✕</button>
  </div>
  <div class="notice" id="notice" hidden></div>
  <div class="notice" id="choice" hidden>
    <span id="length"></span>
    <button class="btn" id="btn-long">Share it anyway</button>
    <a class="btn" id="btn-short" target="_blank" rel="noopener">Make it short</a>
  </div>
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
  const elShare = shadow.getElementById('btn-share');
  const elCopy = shadow.getElementById('btn-copy');
  const elSave = shadow.getElementById('btn-save');
  const elFull = shadow.getElementById('btn-full');
  const elError = shadow.getElementById('btn-error');
  const elClose = shadow.getElementById('btn-close');
  const FULL_KEY = 'venice-sandbox-full';
  const elNotice = shadow.getElementById('notice');
  const elChoice = shadow.getElementById('choice');
  const elLong = shadow.getElementById('btn-long');
  const elShort = shadow.getElementById('btn-short');
  let elFrame = shadow.getElementById('frame');
  const elCode = shadow.getElementById('code');
  const elEmpty = shadow.getElementById('empty');
  const elConsole = shadow.getElementById('console');

  let blocks = [];
  let files = []; // the blocks that can be part of a project
  let projects = []; // blocks that belong together
  let known = new Map();
  let errors = []; // the first few from the preview that is open
  let activeId = ''; // the number of a block, or the id of a project
  let isChosen = false; // whether it was picked from the list
  let loaded = null; // what the preview shows
  let shownCode = ''; // what the code view shows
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
      showNotice(loaded ? loaded.note : '');
      return;
    }
    if (d.type === 'page' && loaded && loaded.pages && loaded.pages[d.page]) {
      openPage(d.page);
      return;
    }
    if (!Array.isArray(d.lines)) return;
    const lines = d.lines.filter(Array.isArray).slice(-1000);
    if (d.type === 'console') showLines(lines, Number(d.skipped) || 0);
    errors = [...errors, ...lines.filter(([level]) => level === 'error').map(([, text]) => String(text))].slice(0, 20);
    elError.hidden = !errors.length;
  });

  // The nearest lines of text above a code block. Models often put the file name there.
  function linesAbove(pre) {
    const lines = [];
    const walker = document.createTreeWalker(pre.closest(PAGE.text) || document.body, NodeFilter.SHOW_TEXT);
    walker.currentNode = pre;
    let box = null;
    let line = '';
    const finish = () => {
      const text = line.replace(/\s+/g, ' ').trim();
      // Not the language or the buttons that sit above the code itself
      if (text.length > 20 || /\.\w/.test(text)) lines.push(text.slice(-300));
      line = '';
    };
    for (let steps = 0; steps < 60 && lines.length < 3; steps += 1) {
      const node = walker.previousNode();
      const parent = node && node.parentElement;
      if (!node || parent.closest('pre')) break;
      const own = parent.closest('p, li, h1, h2, h3, h4, h5, h6, div, td, summary, section, article, button');
      if (own !== box) finish();
      box = own;
      line = node.data + line;
    }
    finish();
    return lines.slice(0, 3);
  }

  // Whether two code blocks are part of the same answer. The page says so. Should Venice change its
  // marks: an answer has text between its code, right next to it. A list of answers doesn't.
  function isSameAnswer(a, b) {
    const [one, other] = [a, b].map((pre) => pre.closest(PAGE.message));
    if (one || other) return one === other;
    let both = a.parentElement;
    let from = a;
    while (!both.contains(b)) {
      from = both;
      both = both.parentElement;
    }
    const to = Array.from(both.children).find((child) => child.contains(b));
    if (Array.from(both.children).some((child) => /^(?:P|H[1-6]|UL|OL|HR|TABLE|BLOCKQUOTE)$/.test(child.tagName))) return true;
    if (/^(?:UL|OL|LI|BLOCKQUOTE|DETAILS)$/.test(both.tagName)) return true;
    // Or each code block is wrapped on its own
    const isAlone = (box, pre) => box.textContent.length - pre.textContent.length < 40;
    return isAlone(from, a) && isAlone(to, b);
  }

  // Whether code is only a draft from the "Thought Process" above an answer. Venice keeps that on the
  // page, even when it's folded away.
  function isDraft(pre) {
    const part = pre.closest(PAGE.foldable);
    return Boolean(part) && /^\s*(?:thought|thinking|reasoning)/i.test(part.previousElementSibling?.textContent);
  }

  function scanBlocks() {
    const found = new Map(); // keeps what is known about blocks that haven't changed
    const before = blocks;
    blocks = [];
    let answer = 0;
    let last = null;
    for (const pre of document.querySelectorAll('pre')) {
      const codeEl = pre.querySelector('code') || pre;
      const code = (codeEl.textContent || '').replace(/\r\n/g, '\n');
      if (code.trim().length < 10) continue;
      const label = labelOf(codeEl, pre);
      const above = linesAbove(pre);
      const key = [label, ...above, code].join('\n');
      found.set(key, known.get(key) || readBlock(label, code, above));
      if (last && !isSameAnswer(last, pre)) answer += 1;
      last = pre;
      blocks.push({ ...found.get(key), answer, key, isThought: isDraft(pre) });
    }
    known = found;
    placeLauncher();
    if (blocks.length && blocks.length === before.length && blocks.every((block, i) => ['key', 'answer', 'isThought'].every((name) => block[name] === before[i][name]))) {
      blocks = before;
      return;
    }
    files = [];
    projects = [];
    try {
      files = readFiles(blocks);
      projects = findProjects(files).map((project) => ({
        ...project,
        id: `p${project.pages.length ? project.pages[0].at : project.start}-${project.answer}`,
        kind: 'project',
        lang: 'project',
        whole: true,
        title: projectTitle(project),
        code: projectText(project.files),
        lines: project.files.reduce((sum, { code }) => sum + code.split('\n').length, 0),
      }));
    } catch (error) { // the single blocks still work
      console.warn('Venice sandbox: looking for projects failed.', error);
    }
    const parts = new Set([...files.filter(({ isPart }) => isPart), ...projects.flatMap((project) => project.files)].map(({ at }) => at));
    blocks.forEach((block, i) => { block.whole = block.whole && !block.isThought && !parts.has(i); });
    // Files of a project go by their names.
    projects.forEach((project) => project.files.forEach((file) => { blocks[file.at].title = fullName(file); }));
    const count = blocks.filter((b) => b.whole).length + projects.length || blocks.length;
    elLauncher.textContent = count ? `◈ Sandbox (${count})` : '◈ Sandbox';
    refreshSelect();
  }

  const itemFor = (id) => blocks[id] || projects.find((project) => project.id === id);

  // What to open first: the newest whole program. Styles alone only if there's nothing better.
  function newestId() {
    const all = [
      ...blocks.map((block, i) => ({ id: String(i), at: i, rank: block.whole ? (block.kind === 'css' ? 1 : 2) : 0 })),
      ...projects.map(({ id, newest }) => ({ id, at: newest, rank: 2 })),
    ];
    return all.reduce((best, item) => (item.rank > best.rank || (item.rank === best.rank && item.at >= best.at) ? item : best)).id;
  }

  // A few lines for a page or a script can't be put in. Say so if the latest answer has some: with
  // nothing else in it, the newest program is still the one before.
  function pieceNote(item) {
    if (activeId !== newestId()) return '';
    const parts = files.filter(({ at }) => (item.files ? item.files.some((file) => file.at === at) : String(at) === activeId));
    const last = Math.max(...parts.map(({ answer }) => answer));
    const old = parts.find((part) => files.some((file) => file.answer > last && !blocks[file.at].whole && changes(file, part)));
    if (old) {
      const [what, all] = item.files ? [blocks[old.at].title, 'file'] : ['this program', 'code'];
      return `The latest answer only changes a piece of ${what}, so this is still the version before it. Ask Venice for the complete ${all}.`;
    }
    const isLeftOut = (file, part) => file.answer === last && file.role === part.role && file.name && !parts.some(({ at }) => at === file.at) && isSameFile(file.name, part.name) && changes(file, part);
    const half = (item.files || []).find((part) => part.answer < last && part.role !== 'style' && files.some((file) => isLeftOut(file, part)));
    return half ? `The latest answer also changes a piece of ${fullName(half)}. That's not in here yet. Ask Venice for the complete file.` : '';
  }

  // 1, 2, 3, 7 becomes 1–3, 7
  const inShort = (numbers) => numbers.reduce((ranges, number) => {
    const last = ranges[ranges.length - 1];
    if (last && number === last[1] + 1) last[1] = number;
    else ranges.push([number, number]);
    return ranges;
  }, []).map(([from, to]) => (from === to ? from : `${from}–${to}`)).join(', ');

  function refreshSelect() {
    if (blocks.length === 0) {
      lastSelectSig = '';
      elSelect.innerHTML = '';
      activeId = '';
      elSelect.disabled = true;
      return;
    }
    const ready = [
      ...blocks.map((b, i) => ({ at: i, whole: b.whole, isThought: b.isThought, id: String(i), text: `${i + 1}. [${b.lang}] ${b.title} (${b.lines}L)` })),
      ...projects.map((p) => ({ at: p.newest + 0.5, whole: true, id: p.id, text: `${inShort(p.files.map(({ at }) => at + 1))}. [${p.files.length} files] ${p.title} (${p.lines}L)` })),
    ].sort((a, b) => a.at - b.at);
    const sig = ready.map((item) => `${item.id}|${item.text}|${item.whole}|${item.isThought}`).join(';;');
    if (sig !== lastSelectSig) {
      lastSelectSig = sig;
      const options = ready.map(({ id, text }) => new Option(text, id));
      const groups = [
        ['Ready to run', ({ whole }) => whole],
        ['Pieces and other code', ({ whole, isThought }) => !whole && !isThought],
        ['Drafts from the thinking', ({ isThought }) => isThought],
      ].map(([label, isIn]) => [label, options.filter((_, i) => isIn(ready[i]))]).filter(([, list]) => list.length);
      if (groups.length > 1) {
        // Newest first, so the latest reply is at the top
        elSelect.replaceChildren(...groups.map(([label, list]) => {
          const group = document.createElement('optgroup');
          group.label = label;
          group.append(...list.reverse());
          return group;
        }));
      } else elSelect.replaceChildren(...options);
      elSelect.disabled = false;
    }
    if (!itemFor(activeId)) activeId = newestId();
    elSelect.value = activeId;
  }

  // Every run gets a new frame. Removing the old one stops whatever was still running in it.
  function replaceFrame(doc) {
    const next = elFrame.cloneNode(false);
    if (doc) next.srcdoc = doc;
    else next.removeAttribute('srcdoc');
    elFrame.replaceWith(next);
    elFrame = next;
    errors = [];
    elError.hidden = true;
    if (!doc) loaded = null;
  }

  function openPage(shown) {
    clearConsole();
    showNotice('');
    shimReady = false;
    clearTimeout(readyTimer);
    const item = loaded;
    try {
      replaceFrame(buildDoc(item, true, shown));
      readyTimer = setTimeout(() => {
        if (!shimReady) {
          showNotice('Preview script did not respond (Venice CSP may block inline scripts). Use "Save .html" to open it locally with no restrictions.');
        }
      }, 1200);
    } catch (err) {
      showNotice(`Iframe blocked (${err.message}). Use "Save .html" to open it locally.`);
    }
  }

  function showCode(item) {
    if (shownCode === activeId + item.code) return;
    shownCode = activeId + item.code;
    elCode.replaceChildren(...(item.files ? item.files.flatMap((file) => {
      const name = document.createElement('div');
      name.className = 'file';
      name.textContent = fullName(file);
      return [name, `${file.code}\n\n`];
    }) : [item.code]));
  }

  function renderActive(forceReload) {
    if (forceReload) elChoice.hidden = true; // it was about another program, or an older version
    const item = itemFor(activeId);
    if (!item) {
      elEmpty.hidden = false;
      elFrame.hidden = true;
      elCode.hidden = true;
      showNotice('');
      clearConsole();
      elSave.textContent = 'Save';
      return;
    }

    elEmpty.hidden = true;
    const canPreview = Boolean(item.kind);
    elShare.hidden = !canPreview;
    elSave.textContent = canPreview ? 'Save .html' : `Save .${EXT_MAP[item.lang] || 'txt'}`;
    elTabPreview.classList.toggle('active', view === 'preview');
    elTabCode.classList.toggle('active', view === 'code');
    const isLoaded = loaded && loaded.activeId === activeId;

    if (view === 'preview' && canPreview) {
      elCode.hidden = true;
      elFrame.hidden = false;
      if (forceReload || !isLoaded || loaded.code !== item.code) {
        loaded = { ...item, activeId, note: pieceNote(item) };
        openPage(0);
      }
    } else {
      clearTimeout(readyTimer);
      if (loaded && !isLoaded) replaceFrame('');
      elFrame.hidden = true;
      elCode.hidden = false;
      showCode(item);
      showNotice(canPreview ? pieceNote(item) : unpreviewableReason(item.lang, item.code));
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
      if (blocks.length) activeId = newestId();
      isChosen = false;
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
    const name = full ? 'Exit full screen' : 'Full screen';
    elFull.title = name;
    elFull.querySelector('span').textContent = name;
    elFull.querySelector('path').setAttribute('d', full ? 'M6 1v5H1M15 6h-5V1M10 15v-5h5M1 10h5v5' : 'M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5'); // four corners
    try { localStorage.setItem(FULL_KEY, full ? '1' : ''); } catch { /* it just won't be remembered */ }
  }

  elFull.addEventListener('click', () => setFull(!elPanel.classList.contains('full')));
  let startsFull = false;
  try { startsFull = Boolean(localStorage.getItem(FULL_KEY)); } catch { /* start in the normal size */ }
  setFull(startsFull);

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
    activeId = elSelect.value;
    isChosen = true;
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
    // The rest of the answer may have come since: then show the project instead of its first file.
    const whole = projects.filter(({ files }) => files.some(({ at }) => String(at) === activeId)).pop();
    if (whole && !isChosen) activeId = whole.id;
    refreshSelect();
    renderActive(true);
  });

  async function copy(text, button, label, done = 'Copied') {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = done;
      setTimeout(() => { button.textContent = label; }, 1200);
    } catch {
      showNotice('Clipboard access was blocked by the browser.');
    }
  }

  // Phones have a menu for links. Computers copy them.
  async function send(title, url, button, label) {
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return; // closed without a choice
      }
    }
    copy(url, button, label, 'Link copied');
  }

  // The program is behind the # of the link, the part of an address that browsers keep to themselves.
  elShare.addEventListener('click', () => {
    const item = itemFor(activeId);
    const isAsking = !elChoice.hidden;
    elChoice.hidden = true;
    if (!item || isAsking) return; // a second tap takes the question away
    if (item.code.length > MAX_SHARED) {
      showNotice('This program is too big for a link. Use "Save .html" and send the file.');
      return;
    }
    const text = answerWith(item);
    const given = host.link && host.link.text === text && host.link.url; // came with a link: that's passed on
    const packed = given ? '' : pack(text);
    const url = given || `${PLAYER}#${packed}`;
    const share = () => {
      elChoice.hidden = true;
      send(item.title, url, elShare, 'Share');
    };
    if (given || url.length <= LONG_LINK) {
      share();
      return;
    }
    shadow.getElementById('length').textContent = `This link has ${url.length.toLocaleString()} characters. Some apps can't take that many.`;
    elLong.onclick = share;
    elShort.href = `${PLAYER}?short=${encodeURIComponent(item.title)}#${packed}`;
    elChoice.hidden = false;
  });

  elShort.addEventListener('click', () => { elChoice.hidden = true; });

  elCopy.addEventListener('click', () => {
    if (itemFor(activeId)) copy(itemFor(activeId).code, elCopy, 'Copy');
  });

  elError.addEventListener('click', () => copy(errorReport(loaded, errors), elError, 'Copy error'));

  elSave.addEventListener('click', () => {
    const block = itemFor(activeId);
    if (!block) return;
    const isHtmlOut = Boolean(block.kind);
    const content = isHtmlOut ? buildDoc(block, false) : block.code;
    const ext = isHtmlOut ? 'html' : (EXT_MAP[block.lang] || 'txt');
    const mime = isHtmlOut ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `venice-artifact-${(block.files ? block.files[0].at : Number(activeId)) + 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });

  Object.assign(host, { unpack, copy, send }); // for the page in app/, which also sets host.link

  function mount() {
    document.body.appendChild(host);
    scanBlocks();
    const obs = new MutationObserver(scheduleScan);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
// Reads the sample chats in tests/snippets/projects. They are answers in Markdown, the way models
// write them. This turns them into what the userscript would find on the page.
//
// A chat starts with the projects that should be found in it, one per line, with the number and
// name of each file ("project: 1 index.html, 2 style.css") or "none". Then comes ---, and then the
// answers, with ===== between them.
const fs = require('fs');
const path = require('path');

const FOLDER = path.join(__dirname, '..', 'snippets', 'projects');

const chats = fs.readdirSync(FOLDER).sort().map((file) => {
  const [, head, body] = /^([^]*?)\n---\n([^]*)$/.exec(fs.readFileSync(path.join(FOLDER, file), 'utf8'));
  return {
    name: file.replace('.md', ''),
    projects: head.split('\n').filter((line) => line.startsWith('project:')).map((line) => line.slice(8).trim()),
    answers: body.split(/^=====$/m),
  };
});
const chat = (name) => chats.find((one) => one.name === name);

// The parts of an answer: { text } or { label, code }, in order
function partsOf(markdown) {
  const parts = [];
  let code = null;
  for (const line of markdown.split('\n')) {
    const fence = /^\s*(`{3,})\s*(\S*)/.exec(line);
    if (code && fence && fence[1].length >= code.fence.length && !fence[2]) {
      parts.push({ label: code.label, code: code.lines.join('\n') });
      code = null;
    } else if (code) code.lines.push(line);
    else if (fence) code = { fence: fence[1], label: fence[2], lines: [] };
    else if (line.trim()) parts.push({ text: line.trim() });
  }
  return parts;
}

// The code blocks of a chat, each with the lines above it (nearest first) and the number of its answer
function blocksOf(answers, { labels = true } = {}) {
  return answers.flatMap((markdown, answer) => {
    let above = [];
    return partsOf(markdown).flatMap((part) => {
      if (part.text) {
        above.unshift(part.text.replace(/^(?:[#>\s*-]|\d+\.)+/, '').replace(/[*_]{2}/g, ''));
        return [];
      }
      const block = { label: labels ? part.label : '', code: part.code, above: above.slice(0, 3), answer };
      above = [];
      return [block];
    });
  });
}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const inline = (text) => escape(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');

const proseOf = (text) => {
  const heading = /^(#+)\s+(.*)/.exec(text);
  if (heading) return `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`;
  if (/^[-*]\s/.test(text)) return `<ul><li>${inline(text.slice(2))}</li></ul>`;
  return `<p>${inline(text)}</p>`;
};

const codeOf = ({ label, code }, labels) => `<pre><code${label && labels ? ` class="language-${label}"` : ''}>${escape(code)}</code></pre>`;

// Nobody has seen how Venice builds its page, so there are several ways to lay out a chat.
const LAYOUTS = {
  // Each answer is one element, with its paragraphs and code next to each other
  plain: (parts, labels) => `<article>${parts.map((part) => (part.text ? proseOf(part.text) : codeOf(part, labels))).join('')}</article>`,
  // Code sits in a frame with a header, deep inside the answer
  framed: (parts, labels) => `<div class="turn"><div><span>DeepSeek</span></div><div class="body"><div class="md">${parts.map((part) => (part.text
    ? proseOf(part.text)
    : `<div class="code"><div class="head"><span>${labels ? part.label : ''}</span><button>Copy</button></div><div>${codeOf(part, labels)}</div></div>`)).join('')}</div></div><div><button>Share</button></div></div>`,
  // Every paragraph and every code block is wrapped on its own
  chunks: (parts, labels) => `<div class="turn">${parts.map((part) => `<div class="chunk">${part.text ? proseOf(part.text) : `<div>${codeOf(part, labels)}</div>`}</div>`).join('')}</div>`,
};

function toHtml(answers, { layout = 'framed', labels = true } = {}) {
  return answers.map((markdown, i) => `${i ? '<div class="turn user"><p>Another question about it, please?</p></div>' : ''}${LAYOUTS[layout](partsOf(markdown), labels)}`).join('\n');
}

module.exports = { chats, chat, blocksOf, toHtml, LAYOUTS: Object.keys(LAYOUTS) };

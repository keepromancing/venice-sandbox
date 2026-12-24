// Reads the sample chats in tests/snippets/projects. They are answers in Markdown, the way models
// write them. This turns them into what the userscript would find on the page.
//
// A chat starts with the projects that should be found in it, one per line, with the number and
// name of each file ("project: 1 index.html, 2 style.css") or "none". Then comes ---, and then the
// answers, with ===== between them. What the model thought first is in <think>, and a question that
// has code in it is above its answer in <ask>.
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

// The parts of an answer: { text } or { label, code }, in order. "from" is "ask" or "think" for
// what comes before the answer itself.
function partsOf(markdown) {
  const parts = [];
  let code = null;
  let from = '';
  for (const line of markdown.split('\n')) {
    const fence = /^\s*(`{3,})\s*(\S*)/.exec(line);
    const border = /^<(\/?)(ask|think)>$/.exec(line);
    if (code && fence && fence[1].length >= code.fence.length && !fence[2]) {
      parts.push({ label: code.label, code: code.lines.join('\n'), from });
      code = null;
    } else if (code) code.lines.push(line);
    else if (fence) code = { fence: fence[1], label: fence[2], lines: [] };
    else if (border) from = border[1] ? '' : border[2];
    else if (line.trim()) parts.push({ text: line.trim(), from });
  }
  return parts;
}
const partsFrom = (parts, from) => parts.filter((part) => part.from === from);

// The code blocks of a chat, each with the lines above it (nearest first) and the number of the
// message it's in
function blocksOf(answers, { labels = true } = {}) {
  let message = -1;
  return answers.map(partsOf).flatMap((parts) => {
    let above = [];
    let last;
    if (partsFrom(parts, 'ask').some(({ code }) => code)) message += 1;
    message += 1;
    return parts.flatMap(({ label, code, text, from }) => {
      if (from !== last) above = [];
      last = from;
      if (text) {
        above.unshift(text.replace(/^(?:[#>\s*-]|\d+\.)+/, '').replace(/[*_]{2}/g, ''));
        return [];
      }
      const block = { label: labels ? label : '', code, above: above.slice(0, 3), answer: from === 'ask' ? message - 1 : message, isThought: from === 'think' };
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

const codeOf = ({ label, code }, labels, isInClass) => `<pre><code${isInClass && label && labels ? ` class="language-${label}"` : ''}><span>${escape(code)}</span></code></pre>`;

// Text and code in a row, with a header above every block
const framed = (parts, labels) => parts.map((part) => (part.text
  ? proseOf(part.text)
  : `<div class="codeblock"><div class="code-block-header"><span>${(labels && part.label) || 'text'}</span><div role="group"><button><span><svg></svg></span>Copy code</button><button aria-label="Download code"><svg></svg></button></div></div><div>${codeOf(part, labels)}</div></div>`)).join('');

const LAYOUTS = {
  // This is how Venice's page was built on December 24, 2026, without the parts that only change
  // its looks. Folded away, the thinking is hidden, but still there.
  venice: (parts, labels, { thinking = 'folded', number }) => {
    const prose = (from) => `<div class="prose">${framed(partsFrom(parts, from), labels)}</div>`;
    const question = partsFrom(parts, 'ask').length ? prose('ask') : '<div class="prose"><p>Another question about it, please?</p></div>';
    const thoughts = partsFrom(parts, 'think').length ? `<div><div><div><p>Thought Process</p></div><svg></svg></div>
      <div class="chakra-collapse" style="overflow: hidden; ${thinking === 'open' ? 'display: block; opacity: 1; height: auto' : 'display: none; opacity: 0; height: 0px'}"><div>${prose('think')}</div></div></div>` : '';
    return `<div data-message-id="q${number}"><div data-message-content="true"><div data-testid="user-message">${question}</div></div></div>
      <div data-message-id="a${number}" style="content-visibility: auto; contain-intrinsic-size: auto 200px"><div><div data-message-content="true" data-role="assistant">
        <div><div><p>DeepSeek V4.1 Flash (1214)</p><p>1.04s</p></div>
        <div class="assistant" data-testid="text-chat-message">${thoughts}<div><div>${prose('')}</div></div></div>
        <div><button aria-label="Copy"></button><button aria-label="Share"></button></div></div></div></div></div>`;
  },
  // Should Venice change that, there are other ways to lay out a chat.
  // Each answer is one element, with its paragraphs and code next to each other
  plain: (parts, labels) => `<article>${parts.map((part) => (part.text ? proseOf(part.text) : codeOf(part, labels, true))).join('')}</article>`,
  // Code sits in a frame with a header, deep inside the answer
  framed: (parts, labels) => `<div class="turn"><div><span>DeepSeek</span></div><div class="body"><div class="md">${parts.map((part) => (part.text
    ? proseOf(part.text)
    : `<div class="code"><div class="head"><span>${labels ? part.label : ''}</span><button>Copy</button></div><div>${codeOf(part, labels, true)}</div></div>`)).join('')}</div></div><div><button>Share</button></div></div>`,
  // Every paragraph and every code block is wrapped on its own
  chunks: (parts, labels) => `<div class="turn">${parts.map((part) => `<div class="chunk">${part.text ? proseOf(part.text) : `<div>${codeOf(part, labels, true)}</div>`}</div>`).join('')}</div>`,
};

function toHtml(answers, { layout = 'venice', labels = true, thinking } = {}) {
  return answers.map((markdown, i) => {
    const html = LAYOUTS[layout](partsOf(markdown), labels, { thinking, number: i });
    return i && layout !== 'venice' ? `<div class="turn user"><p>Another question about it, please?</p></div>${html}` : html;
  }).join('\n');
}

module.exports = { chats, chat, blocksOf, toHtml, LAYOUTS: Object.keys(LAYOUTS) };

const { test, expect } = require('../support/venice');
const { readBlock, readFiles, findProjects, projectTitle, buildDoc, pathMatch } = require('../support/script');
const { chats, chat, blocksOf } = require('../support/answers');

const find = (blocks) => findProjects(readFiles(blocks.map(({ label, code, above, ...rest }) => ({ ...readBlock(label, code, above), ...rest }))));
const listed = (project) => project.files.map(({ at, name, note }) => `${at + 1} ${name}${note ? ` (${note})` : ''}`).join(', ');
const numbers = (text) => text.replace(/(\d+) [^,]*/g, '$1');

test.describe('which code blocks belong together', () => {
  for (const { name, projects, answers } of chats) {
    test(name, () => {
      expect(find(blocksOf(answers)).map(listed)).toEqual(projects);
      // After a reload, Venice shows code without its language.
      expect(find(blocksOf(answers, { labels: false })).map(listed).map(numbers), 'without labels').toEqual(projects.map(numbers));
    });
  }

  test('even when no file has a name', () => {
    for (const { name, projects, answers } of chats) {
      if (name === 'two-pages') continue; // nothing says which page is about.html
      for (const labels of [true, false]) {
        const blocks = blocksOf(answers, { labels }).map((block) => ({ ...block, above: [] }));
        expect(find(blocks).map(listed).map(numbers), name).toEqual(projects.map(numbers));
      }
    }
  });

  test('drafts from the thinking are left out', () => {
    const { projects, answers } = chat('drafts-first');
    // Should Venice's page stop saying what was only a thought, the finished files still win.
    const blocks = blocksOf(answers).map((block) => ({ ...block, isThought: false }));
    expect(find(blocks).map(listed)).toEqual(projects);
    // Drafts are never used, not even if they are all there is.
    expect(find(blocksOf(answers).map((block) => ({ ...block, isThought: true })))).toEqual([]);
  });

  test('also while an answer is still being written', () => {
    for (const { name, answers } of chats) {
      const text = answers.join('\u0000');
      for (let cut = 40; cut < text.length; cut += 97) {
        const part = text.slice(0, cut).split('\u0000');
        part[part.length - 1] += '\n```';
        const show = () => find(blocksOf(part)).forEach((project) => [projectTitle(project), ...project.pages.map((_, i) => buildDoc({ ...project, kind: 'project' }, true, i))]);
        expect(show, `${name}, up to ${cut}`).not.toThrow();
      }
    }
  });
});

// What a follow-up does to a project when it only has pieces of some files. The numbers are those of
// the blocks that the newest version is made of. A + stands for rules added to a stylesheet.
test.describe('a later answer with pieces of files', () => {
  const newest = (answers) => find(blocksOf(answers)).pop().files.map(({ at, note }) => `${at + 1}${note === 'added' ? '+' : ''}`).join(' ');
  const [react] = chat('react-vite').answers; // 2 main.jsx, 3 App.jsx, 4 Board.jsx, 5 Square.jsx, 6 winner.js, 7 App.css, 8 a command
  const [page] = chat('three-files').answers; // 1 a list, 2 index.html, 3 style.css, 4 script.js
  const codeOf = (answer, name) => blocksOf([answer]).find(({ above }) => (above[0] || '').includes(name)).code;
  const app = codeOf(react, 'App.jsx').replace('<Board', '<p className="hint">Three in a row wins.</p>\n      <Board');
  const script = `${codeOf(page, 'script.js')}\n\ndocument.getElementById('clearBtn').onclick = () => taskList.replaceChildren();`;
  const button = '<button id="clearBtn">Clear all</button>';

  for (const [name, before, after, ...parts] of [
    ['a changed rule', react, '2 3 4 5 6 7 9+', ['src/App.css', '.square {\n  width: 60px;\n  height: 60px;\n  font-size: 24px;\n  color: red;\n}']],
    ['a file and a new rule', react, '2 4 5 6 7 9 10+', ['src/App.jsx', app], ['src/App.css', '.hint {\n  color: gray;\n}']],
    ['all styles again', react, '2 3 4 5 6 9', ['src/App.css', `${codeOf(react, 'App.css').replace('60px', '80px')}\n\n.hint {\n  color: gray;\n}`]],
    ['a file and a line of another', react, '2 4 5 6 7 9', ['src/App.jsx', app], ['src/components/Board.jsx', '<div className="board wide">']],
    ['a file and a function of another', react, '2 4 5 6 7 9', ['src/App.jsx', app], ['src/utils/winner.js', 'function isFull(squares) {\n  return squares.every(Boolean);\n}']],
    ['a new file, and lines that use it', react, '2 3 4 5 6 7', ['src/Score.jsx', 'export default function Score({ wins }) {\n  return <p>{wins.X} : {wins.O}</p>;\n}'], ['src/App.jsx', "import Score from './Score';\n\n<Score wins={wins} />"]],
    ['colors for the whole page', page, '2 3 4 5+', ['style.css', ':root {\n  --accent: tomato;\n}']],
    ['a bit of HTML, a script and a rule', page, '2 3 6 7+', ['index.html', button], ['script.js', script], ['style.css', '#clearBtn {\n  color: red;\n}']],
    ['a bit of HTML and lines of a script', page, '2 3 4', ['your HTML', button, 'html'], ['the script', "document.getElementById('clearBtn').onclick = () => {\n  document.getElementById('taskList').replaceChildren();\n};", 'js']],
  ]) {
    test(name, () => {
      const answer = parts.map(([file, text, label = file.split('.').pop()]) => `Change this in ${file}:\n\`\`\`${label}\n${text}\n\`\`\``).join('\n');
      expect(newest([before, answer])).toBe(after);
      expect(newest([before, answer, 'Glad it works!'])).toBe(after);
    });
  }

  test('added rules stay in the versions after that', () => {
    const rule = 'Change this in src/App.css:\n```css\n.square {\n  color: red;\n}\n```';
    expect(newest([react, rule, `**src/App.jsx**\n\`\`\`jsx\n${app}\n\`\`\``])).toBe('2 4 5 6 7 9+ 10');
    expect(newest([react, rule, rule.replace('red', 'blue')])).toBe('2 3 4 5 6 7 9+ 10+');
  });

  test('more lines for an index file go behind the old ones', () => {
    const { answers } = chat('add-to-index');
    const [old, line] = answers.map((answer) => codeOf(answer, 'index.ts').split('\n')).map((lines) => lines.filter((text) => !text.startsWith('//')).join('\n'));
    const indexWith = (lines) => find(blocksOf([answers[0], answers[1].replace(/\/\/ \.\.\.existing exports\n.*/, () => lines)])).pop().files.find(({ name }) => /index/.test(name)).code;
    const [first] = old.split('\n');
    expect(indexWith(line)).toBe(`${old}\n${line}`);
    expect(indexWith(`// ...existing exports\n${line}`)).toBe(`${old}\n${line}`);
    expect(indexWith(`${first}\n${line}`)).toBe(`${old}\n${line}`);
    expect(indexWith("export {\n  default as Scoreboard,\n} from './Scoreboard';")).toBe(`${old}\nexport {\n  default as Scoreboard,\n} from './Scoreboard';`);
    // Complete ones replace it, also if a line has changed.
    for (const all of [`${line}\n${old}`, `${old.replace('./Board', './board/Board')}\n${line}`]) expect(indexWith(all)).toBe(all);
  });

  test('another look replaces the old one', () => {
    const renamed = (name) => `**${name}**\n\`\`\`${name.split('.').pop()}\n${codeOf(react, name.split('/').pop()).replace(/\b(board|square|game|status)\b(?=["\s{])/g, 'neon-$1')}\n\`\`\``;
    expect(newest([react, ['src/App.jsx', 'src/components/Board.jsx', 'src/components/Square.jsx', 'src/App.css'].map(renamed).join('\n\n')])).toBe('2 6 9 10 11 12');
  });
});

test('a file name can be in many places', () => {
  const component = "import Square from './Square';\nexport default function Board() { return <Square />; }";
  for (const [name, label, code, ...above] of [
    ['src/App.jsx', 'jsx', '// src/App.jsx\nexport default () => <p>x</p>;'],
    ['game.js', 'js', '/**\n * File: game.js\n */\nlet score = 0;'],
    ['index.html', 'html', '<!DOCTYPE html>\n<!-- index.html -->\n<html><body>Hi</body></html>'],
    ['src/App.jsx', 'jsx:src/App.jsx', 'export default () => <p>x</p>;'],
    ['style.css', 'css', 'p { color: red; }', '2. CSS (`style.css`)'],
    ['style.css', 'css', 'p { color: red; }', 'It makes the page look better.', 'style.css'],
    ['index.html', 'html', '<p>Hi there</p>', 'Finally, link `style.css` and `game.js` in `index.html`:'],
    ['Board.jsx', 'jsx', component, 'Use `Square.jsx` inside `Board.jsx`:'],
    ['app/(shop)/page.tsx', 'tsx', 'export default () => <p>x</p>;', 'app/(shop)/page.tsx'],
    // Not names of this file
    ['', 'js', 'const scene = new THREE.Scene();', "Here's a Three.js scene:"],
    ['', 'js', 'let score = 0;', 'See https://example.com/app.js for the original.'],
    ['', 'css', 'p { color: red; }', 'Now the styles for index.html:'],
    ['', 'js', 'let score = 0;', 'The score starts at zero.', 'Everything that has to do with drawing the board is still in game.js, as we saw in the last step.'],
  ]) expect(readBlock(label, code, above).file.name, above[0] || code.slice(0, 40)).toBe(name);
});

test('paths and names are compared from the end', () => {
  for (const [a, b, match] of [
    ['./components/Board', 'src/components/Board.jsx', 2],
    ['./Board', 'src/components/Board.jsx', 1],
    ['@/lib/format', 'lib/format.ts', 2],
    ['./components', 'src/components/index.js', 1],
    ['/src/main.jsx', 'src/main.jsx', 2],
    ['script.js?v=2', 'script.js', 1],
    ['style.css', 'styles.css', 0],
    ['./Card.module.css', 'Card.css', 0],
  ]) expect(pathMatch(a, b), `${a} and ${b}`).toBe(match);
});

test('projects are named after what they show', () => {
  for (const [name, title] of [
    ['three-files', 'To-Do List'],
    ['react-vite', 'Tic Tac Toe'],
    ['vite-page', 'Mood tracker'],
    ['nextjs', 'Home'],
    ['barrel-and-context', 'App'],
    ['script-with-styles', 'script.js'],
  ]) expect(projectTitle(find(blocksOf(chat(name).answers))[0]), name).toBe(title);
});

test('pieces and helpers do not count as programs', () => {
  const whole = (label, code) => readBlock(label, code).whole;
  expect(whole('js', "function greet() {\n  title.textContent = 'Hi';\n}")).toBe(false);
  expect(whole('js', "function greet() {\n  document.body.textContent = 'Hi';\n}\ngreet();")).toBe(true);
  expect(whole('js', "class App {\n  start() { document.body.append('Hi'); }\n}\nnew App().start();")).toBe(true);
  expect(whole('js', "class App {\n  constructor() { document.body.append('Hi'); }\n}\nconst app = new App();")).toBe(true);
  expect(whole('js', "(() => {\n  document.body.append('Hi');\n})();")).toBe(true);
  expect(whole('html', '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>')).toBe(false);
  expect(whole('html', '<!doctype html><html><body><div id="root"></div><script src="https://example.com/app.js"></script></body></html>')).toBe(true);
});

test('code with gaps in it is not a complete file', () => {
  const hasGaps = (label, code) => readBlock(label, code).file.hasGaps;
  for (const [label, code] of [
    ['jsx', 'export default function App() {\n  // ... existing code\n  return <p>x</p>;\n}'],
    ['js', '// Rest of the code stays the same\nfunction draw() {}'],
    ['js', 'const a = 1;\n// ...\nconst b = 2;'],
    ['jsx', 'export default () => (\n  <main>\n    {/* ... */}\n    <p>x</p>\n  </main>\n);'],
    ['css', '/* ... other styles ... */\n.a { color: red; }'],
    ['html', '<body>\n  <!-- existing content -->\n  <p>x</p>\n</body>'],
    ['ts', 'export const WIN_LINES = [...];\nexport const SIZE = 9;'],
    ['js', 'function play(board) { ... }\nplay([]);'],
    ['jsx', 'export default () => <p style={...}>x</p>;'],
    ['js', 'const best = minimax(...);'],
    ['css', '.a { ... }\n.b { color: red; }'],
  ]) expect(hasGaps(label, code), code).toBe(true);
  for (const [label, code] of [
    ['js', 'function send(message) {\n  // ...\n}\nsend(1);'],
    ['js', '// The other player moves next\nlet turn = 1;'],
    ['js', 'const all = [...first, ...rest];'],
    ['js', 'function add(...numbers) { return sum(...numbers); }'],
    ['jsx', 'export default () => <button title="[...]">Loading (...)</button>;'],
    ['css', '/* Previous button */\n.a { color: red; }'],
  ]) expect(hasGaps(label, code), code).toBe(false);
});

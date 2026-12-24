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

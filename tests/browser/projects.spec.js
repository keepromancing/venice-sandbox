const { test, expect } = require('../support/venice');
const { chats, chat, LAYOUTS } = require('../support/answers');
const { code } = require('../snippets/code');
const fs = require('fs');

// What to do in each sample project, and what it should show then: [text, action, [element, its color]]
const click = (selector) => (preview) => preview.locator(selector).click();
const press = (...names) => async (preview) => { for (const name of names) await preview.getByRole('button', { name, exact: true }).click(); };
const RUNS = {
  'add-component': [/^\s*BANANA\s*$/],
  'add-styles': [/Ada/, null, ['.name', 'rgb(255, 0, 255)']],
  'add-to-index': [/Moves so far: 1\s+O moves/, click('button')],
  'babel-in-page': [/n is 2/, click('button')],
  'barrel-and-context': [/Theme: dark/, click('button'), ['button', 'rgb(0, 0, 77)']],
  'circle-of-imports': [/Ada 1, Ada 2/],
  'component-with-styles': [/New/, null, ['.badge', 'rgb(0, 0, 99)']],
  'console-typescript': [/Balance: 75/],
  'create-react-app': [/2 in cart/, click('button')],
  'css-modules': [/card\s+panel/, null, ['text=card', 'rgb(11, 0, 0)'], ['text=panel', 'rgb(0, 11, 0)']],
  'deferred-library': [/1 < 2 < 3/],
  'drafts-first': [/X\s+O[^]*|O[^]*X/, async (preview) => { await preview.getByLabel('Cell 1, empty').click(); await preview.getByLabel(/, O$/).waitFor(); }, ['[aria-label="Cell 1, X"]', 'rgb(37, 99, 235)']],
  flask: [/Hello from Flask/, null, ['h1', 'rgb(60, 0, 60)']],
  'forgot-exports': [/Due Dec 24/],
  'like-codepen': [/Pressed/, click('#go'), ['#go', 'rgb(3, 233, 244)']],
  'look-alikes': [/square: 9\s+circle: 28/],
  'module-in-page': [/Engine running/],
  'name-mismatch': [/Sunny, 21°/, null, ['#weather', 'rgb(0, 0, 120)']],
  'named-or-default': [/MIXED UP!/],
  'names-in-comments': [/6/, click('text="+"'), ['#value', 'rgb(200, 0, 0)']],
  'names-in-fences': [/09:00/],
  nextjs: [/Count: 4\.0/, click('button')],
  'no-names': [/Background: green/, click('#flip'), ['.btn', 'rgb(0, 0, 200)']],
  'one-file-or-three': [/Separate files/, null, ['#hello', 'rgb(20, 0, 0)']],
  'page-comes-last': [/Score: 10/],
  'page-with-json': [/Mug: \$9\s+Tee: \$19/],
  pairs: [/dots/, null, ['.dots', 'rgb(0, 1, 1)']],
  'piece-of-script': [/Hello Mo/, async (preview) => { await preview.fill('#name', 'Mo'); await preview.click('#greet'); }],
  'plain-modules': [/Score: 5/, async (preview) => { await preview.getByText('Score: 0').waitFor(); await preview.click('#click'); }, ['#score', 'rgb(5, 6, 7)']],
  'quiz-with-json': [/Score: 2 \/ 2/, press('4', 'Paris')],
  'react-vite': [/Next player: O/, click('.square >> nth=0'), ['.square >> nth=0', 'rgb(1, 2, 3)']],
  'react-without-names': [/9s left/, click('button')],
  'script-not-sent': [/Hi, I'm Mo/, null, ['.hero', 'rgb(40, 0, 40)']],
  'script-with-styles': [/Tile 3/, null, ['text=Tile 2', 'rgb(33, 0, 33)']],
  'server-and-page': [/12:00/, null, ['.clock', 'rgb(0, 50, 50)']],
  'shared-globals': [/Orc hits Hero: 7 hp left/],
  'step-by-step': [/Length 2, score 2/],
  'styles-import-styles': [/Themed/, null, ['.note', 'rgb(70, 0, 0)']],
  'svg-import': [/^\s*$/, async (preview) => expect.poll(() => preview.evaluate(() => { const image = document.querySelector('img'); return image ? image.naturalWidth : 0; })).toBeGreaterThan(0)],
  'three-files': [/Buy milk\s+Water plants/, async (preview) => { await preview.fill('#taskInput', 'Water plants'); await preview.click('#addBtn'); }, ['#taskList li >> nth=1', 'rgb(0, 100, 0)']],
  'three-js': [/length 3, 48 points/],
  'three-js-split': [/Scene: 5/],
  'two-pages': [/Welcome home[^]*© 2026/, null, ['.link >> nth=0', 'rgb(7, 7, 7)']],
  'two-projects': [/^\s*3\b/, press('1', '+', '2', '='), ['.display', 'rgb(2, 0, 0)']],
  'typescript-page': [/Correct!/, click('#try'), ['.result', 'rgb(0, 80, 0)']],
  'update-script': [/^\s*1\b/, click('#start')],
  'update-styles': [/^\s*6/, click('#roll'), ['#dice', 'rgb(240, 240, 240)']],
  'vite-page': [/Mood tracker, development/],
  'whole-then-split': [/^\s*X/, click('.square >> nth=0')],
  'with-config-and-tests': [/1 \+ 2 = 3/],
  'with-gaps': [/010/, click('button >> nth=1')],
};
const LOGS = { 'named-or-default': 2, 'script-not-sent': 1, 'babel-in-page': 1 }; // those with something to mention

test.describe('projects', () => {
  for (const { name, projects, answers } of chats.filter((one) => one.projects.length)) {
    test(name, async ({ venice }) => {
      const [text, act, ...looks] = RUNS[name];
      await venice.openChat(answers);
      expect((await venice.look()).block).toContain(`[${projects[projects.length - 1].split(', ').length} files]`);
      const preview = await venice.preview();
      if (act) await act(preview);
      await venice.until((now) => text.test(now.text) && now.log.length === (LOGS[name] || 0));
      for (const [element, color] of looks) await expect(preview.locator(element)).toHaveCSS('color', color);
      await expect(venice.ui('btn-error')).toBeHidden();
    });
  }
});

// Venice marks its answers. The other layouts are for the day that it changes its page.
test.describe('telling one answer from the next', () => {
  for (const layout of LAYOUTS) {
    test(layout, async ({ venice }) => {
      for (const [name, ...ready] of [
        ['add-component', /^3–5\. /, /^2–4\. /, /^1–2\. /],
        ['update-styles', /^1, 3–4\. /, /^1–3\. /],
        ['two-projects', /^4–6\. .*Calculator/, /^1–3\. .*Notes/],
        ['add-styles', /^1–3\. /, /^1–2\. /],
      ]) {
        for (const labels of [true, false]) {
          await venice.openChat(chat(name).answers, { layout, labels });
          const list = await venice.ready();
          expect(list).toHaveLength(ready.length);
          list.forEach((item, i) => expect(item).toMatch(ready[i]));
          await expect(venice.ui('launcher')).toHaveText(`◈ Sandbox (${ready.length})`);
        }
      }
    });
  }
});

test.describe('the panel with a project', () => {
  test('lists the files by their names', async ({ venice }) => {
    await venice.openChat(chat('react-vite').answers);
    const pieces = await venice.ui('select').evaluate((select) => Array.from(select.querySelectorAll('optgroup:last-child option'), (option) => option.textContent));
    expect(pieces).toContain('5. [jsx] src/components/Square.jsx (7L)');
    expect(await venice.ready()).toEqual(['2–7. [6 files] Tic Tac Toe (78L)']);
    // One of them can still be opened alone.
    await venice.ui('select').selectOption('4');
    await venice.until((seen) => seen.block.includes('Square.jsx') && seen.previewing);
  });

  for (const thinking of ['folded', 'open']) {
    test(`keeps drafts from the thinking apart, ${thinking}`, async ({ venice }) => {
      const { answers } = chat('drafts-first');
      await venice.openChat(answers, { thinking });
      expect(await venice.ready()).toEqual(['7–13. [7 files] Tic-Tac-Toe (533L)']);
      expect(await venice.ready('Drafts from the thinking')).toEqual([
        '5. [tsx] Controls (39L)', '4. [tsx] Board (27L)', '3. [tsx] Cell (24L)', '2. [tsx] type CellProps = { (11L)', "1. [ts] export type Player = 'X' | 'O'; (18L)",
      ]);
      await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (1)');
      // A question that only made it think doesn't replace the game.
      const thought = answers[0].slice(0, answers[0].indexOf('</think>'));
      await venice.openChat([...answers, `${thought}</think>\n\nIt looks at every move that is left.`], { thinking });
      expect((await venice.look()).block).toBe('7–13. [7 files] Tic-Tac-Toe (533L)');
      await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (1)');
    });
  }

  test('code in another part that can be folded away still counts', async ({ venice, page }) => {
    await venice.openChat(['<think>\n```html\n<h1>Made with a tool</h1>\n```\n</think>\nI made the page.\n```css\nh1 { color: red; }\n```']);
    expect(await venice.ready('Drafts from the thinking')).toEqual(['1. [html] Made with a tool (1L)']);
    await page.getByText('Thought Process').evaluate((heading) => { heading.textContent = 'Created index.html'; });
    await expect.poll(() => venice.ready()).toEqual(['1–2. [2 files] Made with a tool (2L)']);
  });

  test('opens the single file when a later answer has everything in one', async ({ venice }) => {
    const { answers } = chat('react-without-names');
    await venice.openChat([...answers, "Here it is in one file:\n```tsx\nexport default function App() {\n  return <h1>All in one</h1>;\n}\n```"]);
    await venice.until((seen) => /All in one/.test(seen.text) && seen.block === '5. [tsx] All in one (3L)');
    expect(await venice.ready()).toEqual(['5. [tsx] All in one (3L)', '1–4. [4 files] App (36L)']);
  });

  test('shows and copies all files', async ({ venice }) => {
    await venice.openChat(chat('names-in-comments').answers);
    await venice.ui('tab-code').click();
    await expect(venice.ui('code').locator('.file')).toHaveText(['index.html', 'styles.css', 'app.js']);
    await expect(venice.ui('code')).toContainText('count += by;');
    const text = await venice.copied('btn-copy');
    expect(text).toMatch(/^index\.html\n```html\n<!-- index\.html -->[^]*<\/html>\n```\n\nstyles\.css\n```css\n[^]*\n```\n\napp\.js\n```js\n[^]*change\(0\);\n```$/);
  });

  test('picks up the rest of an answer that was still being written', async ({ venice }) => {
    const [answer] = chat('three-files').answers;
    await venice.openChat([answer.slice(0, answer.indexOf('### style.css'))]);
    await venice.until((seen) => /To-Do List/.test(seen.text) && /Not in this chat: style\.css, script\.js/.test(seen.log.join()));
    await venice.write([answer]);
    await expect(venice.ui('select').locator('option', { hasText: '[3 files]' })).toHaveCount(1);
    await venice.ui('btn-reload').click();
    await venice.until((seen) => /Buy milk/.test(seen.text) && seen.block.includes('[3 files]') && !seen.log.length);
  });

  test('says so when an answer only has a piece', async ({ venice }) => {
    await venice.openChat(chat('piece-of-script').answers);
    await venice.until((seen) => /only changes a piece of script\.js/.test(seen.notice));
    await venice.openChat(chat('one-file-explained').answers);
    await venice.until((seen) => /0\.0/.test(seen.text) && !seen.notice);
  });

  test('adds a few rules, and says which piece of a file is left out', async ({ venice }) => {
    const [first] = chat('react-vite').answers;
    const [app] = first.split('**src/App.jsx**\n\n')[1].split('\n\n**');
    await venice.openChat([first, `**src/App.jsx**\n${app.replace('Next player', 'Up next')}\n\nIn src/App.css:\n\`\`\`css\n.square {\n  color: rgb(9, 8, 7);\n}\n\`\`\``]);
    await venice.until((seen) => /Up next: X/.test(seen.text) && !seen.notice);
    const square = (await venice.preview()).locator('.square >> nth=0');
    await expect(square).toHaveCSS('color', 'rgb(9, 8, 7)');
    await expect(square).toHaveCSS('width', '60px');
    await venice.openChat([first, `**src/App.jsx**\n${app.replace('Next player', 'Up next')}\n\nIn src/components/Board.jsx:\n\`\`\`jsx\n<div className="board wide">\n\`\`\``]);
    await venice.until((seen) => /Up next: X/.test(seen.text) && /also changes a piece of src\/components\/Board\.jsx/.test(seen.notice));
    await venice.openChat([first, "**src/Hint.jsx**\n```jsx\nexport default function Hint({ text }) {\n  return <p className=\"hint\">{text.trim()}</p>;\n}\n```\n\nIn src/App.jsx:\n```jsx\nimport Hint from './Hint';\n\n<Hint text=\"Three in a row wins.\" />\n```\n\nIn src/App.css:\n```css\n.hint {\n  color: gray;\n}\n```"]);
    await venice.until((seen) => /Next player: X/.test(seen.text) && /only changes a piece of src\/App\.jsx/.test(seen.notice));
  });

  test('adds rules to a CSS module', async ({ venice }) => {
    await venice.openChat([...chat('css-modules').answers, 'In Card.module.css:\n```css\n.box {\n  letter-spacing: 3px;\n}\n```']);
    const card = (await venice.preview()).locator('text=card').first();
    await expect(card).toHaveCSS('letter-spacing', '3px');
    await expect(card).toHaveCSS('color', 'rgb(11, 0, 0)');
  });

  test('links lead to the other pages', async ({ venice }) => {
    await venice.openChat([chat('two-pages').answers[0].replace('<h1>About us</h1>', '<h1>About us</h1>\n  <button onclick="missing()">?</button>')]);
    await venice.until((seen) => /Welcome home/.test(seen.text));
    await (await venice.preview()).click('text=About');
    await venice.until((seen) => /About us[^]*© 2026/.test(seen.text));
    await (await venice.preview()).click('text="?"');
    await venice.until((seen) => /missing is not defined/.test(seen.log.join()));
    await (await venice.preview()).click('text=Home');
    await venice.until((seen) => /Welcome home/.test(seen.text) && !seen.log.length);
  });
});

test.describe('errors in a project', () => {
  const page = (script = '') => code`
**index.html**
\`\`\`html
<!DOCTYPE html>
<html>
<head>
  <title>Broken</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <p id="out">Out</p>
  <script src="first.js"></script>
  <script src="second.js"></script>
  MORE
</body>
</html>
\`\`\`
**style.css**
\`\`\`css
p {
  color: red;
}
\`\`\``.replace('MORE', script);
  const file = (name, text) => `\n**${name}**\n\`\`\`${name.split('.').pop()}\n${text}\n\`\`\``;

  for (const [name, answer, error, line] of [
    ['in a script of the page', page() + file('first.js', 'let n = 1;\nn += 1;') + file('second.js', 'const out = 1;\n\nfunction go() {\n  missing();\n}\n\ngo();'),
      /missing is not defined\n {4}at go, line 4 of second\.js/, '> 4 |   missing();'],
    ['in the page itself', page('<script>\n    missing();\n  </script>') + file('first.js', 'let n = 1;\nn += 1;') + file('second.js', 'n += 1;\nn += 2;'),
      /missing is not defined\n {4}at .*line 12 of index\.html/, '> 12 |     missing();'],
    ['a syntax error in a script of the page', page() + file('first.js', 'let n = 1;') + file('second.js', 'const list = [\n  1,\n  2;\n'),
      /SyntaxError: [^]*line 3 of second\.js/, '> 3 |   2;'],
    ['in a component', file('App.jsx', "import Card from './Card';\n\nexport default function App() {\n  return <Card />;\n}") + file('Card.jsx', 'export default function Card({ user }) {\n  return (\n    <b>{user.name}</b>\n  );\n}'),
      /TypeError: [^]*at Card, line 3 of Card\.jsx/, '> 3 |     <b>{user.name}</b>'],
    ['a syntax error in a component', file('App.jsx', "import Card from './Card';\nexport default () => <Card />;") + file('Card.jsx', 'export default function Card() {\n  const n = [1, 2;\n  return <b>{n}</b>;\n}'),
      /^Syntax error in Card\.jsx: .*\(2:17\)$/m, '> 2 |   const n = [1, 2;'],
    ['in a module', page('<script type="module">\n    import { go } from "./go.js";\n    go();\n  </script>').replace(/.*(?:first|second)\.js.*\n/g, '') + file('go.js', '// go.js\nexport function go() {\n  missing();\n}'),
      /missing is not defined\n {4}at go, line 3 of go\.js\n {4}at .*line 11 of index\.html/, '> 3 |   missing();'],
    ['an export that is not there', file('App.jsx', "import { Cart } from './Card';\nexport default () => <Cart />;") + file('Card.jsx', 'export const Card = () => <b>1</b>;\nexport const Deck = () => <b>2</b>;'),
      /App\.jsx asks Card\.jsx for "Cart", but that file doesn't export it/, '> 2 | export default () => <Cart />;'],
  ]) {
    test(name, async ({ venice }) => {
      await venice.openChat([answer]);
      await expect(venice.ui('btn-error')).toBeVisible();
      const message = await venice.copied('btn-error');
      expect(message).toMatch(/^I ran your project ".+" \(.*\) and got this error:/);
      expect(message).toMatch(error);
      expect(message).toContain(line);
      expect(message).toContain('Send me every file you change again, complete and with its file name above the code.');
    });
  }

  test('the answer to the error message replaces the broken file', async ({ venice }) => {
    const [broken, fixed] = chat('update-script').answers;
    await venice.openChat([broken]);
    await (await venice.preview()).click('#start');
    await expect(venice.ui('btn-error')).toBeVisible();
    const message = await venice.copied('btn-error');
    expect(message).toContain('> 7 |   time.textContent = secnds;');
    await venice.write([broken, `<ask>\n${message}\n</ask>\n${fixed}`]);
    await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (2)');
    await venice.ui('btn-close').click();
    await venice.ui('launcher').click();
    await (await venice.preview()).click('#start');
    await venice.until((seen) => /^\s*1\b/.test(seen.text) && !seen.log.length);
  });

  test('endless loops in a file can be stopped', async ({ venice, page: tab }) => {
    test.setTimeout(60000);
    tab.on('dialog', (dialog) => dialog.dismiss());
    const loop = "document.body.append('started');\nlet n = 1;\nwhile (n > 0) {\n  n = n % 5 + 1;\n}";
    for (const [answer, name] of [
      [page() + file('first.js', 'let first = 1;\nfirst += 1;') + file('second.js', loop), 'second.js'],
      [file('main.js', `import './loop.js';\n${loop.split('\n')[0]}`) + file('loop.js', loop), 'loop.js'],
    ]) {
      await venice.openChat([answer]);
      const seen = await venice.until((now) => /Stopped, because/.test(now.log.join() + now.text), 25000);
      expect(seen.log.join() + seen.text).toContain(`line 3 of ${name}`);
    }
  });
});

test.describe('saved projects', () => {
  const save = async (venice, page, context, info) => {
    const [download] = await Promise.all([page.waitForEvent('download'), venice.ui('btn-save').click()]);
    const file = info.outputPath('saved.html');
    await download.saveAs(file);
    const own = await context.newPage();
    await own.goto(`file://${file}`);
    return { own, text: fs.readFileSync(file, 'utf8') };
  };

  for (const name of ['three-files', 'react-vite', 'plain-modules', 'three-js-split', 'page-with-json', 'css-modules', 'deferred-library', 'console-typescript']) {
    test(`${name} works as one file`, async ({ venice, page, context }, info) => {
      await venice.openChat(chat(name).answers);
      const { own, text } = await save(venice, page, context, info);
      const [shows, act, ...looks] = RUNS[name];
      if (act) await act(own);
      await expect(own.locator('body')).toHaveText(shows, { useInnerText: true });
      for (const [element, color] of looks) await expect(own.locator(element)).toHaveCSS('color', color);
      expect(text).not.toContain('__vcsSkip--');
    });
  }

  test('a site keeps its pages', async ({ venice, page, context }, info) => {
    await venice.openChat(chat('two-pages').answers);
    const { own } = await save(venice, page, context, info);
    await own.click('text=About');
    await expect(own.locator('h1')).toHaveText('About us');
    await expect(own.locator('#year')).toHaveText('© 2026');
    await own.click('text=Home');
    await expect(own.locator('h1')).toHaveText('Welcome home');
  });
});

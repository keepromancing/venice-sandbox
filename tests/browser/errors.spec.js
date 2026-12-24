const { test, expect, USERSCRIPT } = require('../support/venice');
const { code } = require('../snippets/code');

test.describe('the copy error button', () => {
  // Catches what a button puts on the clipboard.
  async function copied(venice, button = 'btn-error') {
    await venice.page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copied = text; } } });
    });
    await venice.ui(button).click();
    await expect(venice.ui(button)).toHaveText('Copied');
    return venice.page.evaluate(() => window.copied);
  }

  // A real case: a model left out one bracket.
  test('gives Venice a missing bracket in React code to fix', async ({ venice }) => {
    await venice.open([{ label: 'tsx', code: code`
import { useState } from 'react';

const LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
 6, 7, 8],
  [0, 3, 6],
];

export default function App() {
  const [n] = useState<number>(LINES.length);
  return <h1>Tic-Tac-Toe {n}</h1>;
}` }]);
    await expect(venice.ui('btn-error')).toBeVisible();
    expect(await copied(venice)).toBe(code`
I ran your code "App" (tsx, 13 lines) and got this error:

\`\`\`
Syntax error: Unexpected token (7:3)
\`\`\`

It points at line 7, but the mistake can be just before it:

\`\`\`
  4 |   [0, 1, 2],
  5 |   [3, 4, 5],
  6 |  6, 7, 8],
> 7 |   [0, 3, 6],
  8 | ];
  9 |
\`\`\`

Please fix it and send me the complete code again.`);
    await expect(venice.ui('btn-error')).toHaveText('Copy error');
  });

  for (const [name, label, text, error, line] of [
    ['a React component', 'jsx', 'export default function Card({ user }) {\n  return <p>{user.name}</p>;\n}', /TypeError: .*\n {4}at Card, line 2/, '> 2 |   return <p>{user.name}</p>;'],
    ['a script that draws', 'js', "document.getElementById('app').textContent = 'hi';\nmissing();", /missing is not defined\n {4}at .*line 2/, '> 2 | missing();'],
    ['a script that prints', 'js', "console.log('start');\nmissing();", /missing is not defined\n {4}at .*line 2/, '> 2 | missing();'],
    ['a terminal program', 'js', "const rl = require('readline').createInterface({ input: process.stdin });\nmissing();", /missing is not defined\n {4}at line 2/, '> 2 | missing();'],
    ['an HTML page', 'html', '<!DOCTYPE html>\n<html><body>\n<script>\nmissing();\n</script>\n</body></html>', /missing is not defined\n {4}at .*line 4/, '> 4 | missing();'],
  ]) {
    test(`works for ${name}`, async ({ venice }) => {
      await venice.open([{ label, code: text }]);
      await expect(venice.ui('btn-error')).toBeVisible();
      const message = await copied(venice);
      expect(message).toMatch(error);
      expect(message).toContain(line);
    });
  }

  test('is only there while something is wrong', async ({ venice }) => {
    await venice.open([{ label: 'html', code: '<h1>Fine</h1><script>console.warn("just a warning")</script>' }, { label: 'js', code: "document.body.append('x');\nconsole.error('oops');\nconsole.clear();" }]);
    await expect(venice.ui('btn-error')).toBeVisible();
    await venice.ui('select').selectOption('0');
    await venice.until((seen) => /Fine/.test(seen.text) && seen.log.length === 1);
    await expect(venice.ui('btn-error')).toBeHidden();
  });

  test("a library that can't be downloaded isn't the code's mistake", async ({ venice }) => {
    const script = USERSCRIPT.replaceAll('https://unpkg.com/', 'https://unpkg.com/gone/');
    await venice.open([{ label: 'jsx', code: 'export default () => <p>x</p>;' }], { script });
    await venice.until((seen) => /couldn't load/.test(seen.text) && /could not be downloaded/.test(seen.log.join()));
    await expect(venice.ui('btn-error')).toBeHidden();
  });

  test('the ordinary copy button still copies the code', async ({ venice }) => {
    await venice.open([{ label: 'html', code: '<h1>Mine</h1>' }]);
    expect(await copied(venice, 'btn-copy')).toBe('<h1>Mine</h1>');
    await expect(venice.ui('btn-copy')).toHaveText('Copy');
  });
});

test.describe('the buttons on a phone', () => {
  test.use({ viewport: { width: 360, height: 738 } });

  test('fit in two rows, with the error button', async ({ venice }) => {
    await venice.open([{ label: 'js', code: "document.body.append('x');\nmissing();" }]);
    await expect(venice.ui('btn-error')).toBeVisible();
    const rows = () => venice.ui('panel').evaluate((panel) => new Set(Array.from(panel.querySelectorAll('.bar > *:not([hidden])'), (part) => Math.round(part.getBoundingClientRect().top / 20))).size);
    expect(await rows()).toBe(2);
  });
});

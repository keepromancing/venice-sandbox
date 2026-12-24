const { test, expect } = require('../support/venice');
const { code } = require('../snippets/code');
const fs = require('fs');

test.describe('saved files', () => {
  const loop = 'for (let i = 0; i < 3; i++) { total += i; }';

  for (const [name, label, text, use] of [
    ['React', 'tsx', code`
import { useState } from 'react';

let total: number = 0;
for (let i = 0; i < 3; i++) { total += i; }

export default function App() {
  const [n, setN] = useState<number>(total);
  return <button onClick={() => setN(n + 1)}>n={n}</button>;
}`, async (page) => {
      await page.locator('button').click();
      await expect(page.locator('#root')).toHaveText('n=4');
    }],
    ['a script that draws', 'js', `let total = 0;\n${loop}\ndocument.getElementById('app').textContent = '</script> ' + total;`, (page) => expect(page.locator('#app')).toHaveText('</script> 3')],
    ['a script that prints', 'js', `let total = 0;\n${loop}\nconsole.log({ total });\nconsole.log('two');`, (page) => expect(page.locator('#__vc_out')).toHaveText(/\{ total: 3 \}\s*two/)],
    ['a terminal program', 'js', `const rl = require('readline').createInterface({ input: process.stdin });\nlet total = 0;\n${loop}\nrl.question('Q? ', (x) => { console.log(total + x); });`, async (page) => {
      await page.locator('#__vcs_in').fill('z');
      await page.locator('#__vcs_in').press('Enter');
      await expect(page.locator('#__vcs_term')).toHaveText(/Q\? z\s*3z/);
    }],
    ['an HTML page', 'html', `<!DOCTYPE html>\n<html>\n<body>\n<h1></h1>\n<script>\nlet total = 0;\n${loop}\ndocument.querySelector('h1').textContent = '© Mine ' + total;\n</script>\n</body>\n</html>`, (page) => expect(page.locator('h1')).toHaveText('© Mine 3')],
  ]) {
    test(`${name}: works on its own, with the code as written`, async ({ venice, page, context }, info) => {
      await venice.open([{ label, code: text }]);
      const [download] = await Promise.all([page.waitForEvent('download'), venice.ui('btn-save').click()]);
      const file = info.outputPath('saved.html');
      await download.saveAs(file);
      expect(fs.readFileSync(file, 'utf8')).toContain(loop);
      const own = await context.newPage();
      await own.goto(`file://${file}`);
      await use(own);
    });
  }
});

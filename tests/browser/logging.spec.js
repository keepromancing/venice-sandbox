const { test, expect } = require('../support/venice');
const snippets = require('../snippets/logging');

test.describe('logging', () => {
  for (const [name, label, code, where, looksRight] of snippets) {
    test(name, async ({ venice }) => {
      await venice.open([{ label, code }]);
      await venice.until((seen) => (where === 'page' ? looksRight(seen.text) && !seen.log.length : looksRight(seen.log.join('\n'))), 20000);
    });
  }

  // Version 1.2.1 froze Firefox for 79 seconds here.
  test("20,000 lines don't hold up the page", async ({ venice, page }) => {
    await venice.open([{ label: 'js', code: "document.body.append('game');\nfor (let i = 0; i < 20000; i++) console.log(i);" }], { panel: false });
    await page.evaluate(() => {
      let last = performance.now();
      window.longestWait = 0;
      setInterval(() => {
        const now = performance.now();
        window.longestWait = Math.max(window.longestWait, now - last);
        last = now;
      }, 20);
    });
    await venice.ui('launcher').click();
    await venice.until((seen) => seen.log.at(-1) === '19999', 20000);
    expect(await page.evaluate(() => window.longestWait)).toBeLessThan(2500);
  });
});

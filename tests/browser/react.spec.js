const { test } = require('../support/venice');
const short = require('../snippets/react');
const longer = require('../snippets/longer');

test.describe('React', () => {
  for (const [name, label, code, looksRight, { click } = {}] of short) {
    test(name, async ({ venice }) => {
      await venice.open([{ label, code }]);
      if (click) await (await venice.preview()).locator(click).click();
      await venice.until(looksRight);
    });
  }
});

test.describe('longer React', () => {
  for (const [name, label, code, act, looksRight] of longer) {
    test(name, async ({ venice }) => {
      await venice.open([{ label, code }]);
      if (act) {
        await venice.until((seen) => seen.root);
        await act(await venice.preview());
      }
      await venice.until(looksRight);
    });
  }
});

// Venice seems to leave the language out when a chat is reloaded.
test.describe('React without a language label', () => {
  for (const [name, label, code, looksRight, { click } = {}] of short) {
    if (!label || name === 'nothing to show') continue;
    test(name, async ({ venice }) => {
      await venice.open([{ code }]);
      if (click) await (await venice.preview()).locator(click).click();
      await venice.until(looksRight);
    });
  }
});

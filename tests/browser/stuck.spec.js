const { test, expect } = require('../support/venice');
const { stuck, busy } = require('../snippets/stuck');

const everything = (seen) => [...seen.log, seen.text].join('\n');

test.describe('code that never stops', () => {
  test.setTimeout(60000);

  for (const [name, label, code, place, { click } = {}] of stuck) {
    test(name, async ({ venice, page }) => {
      const questions = [];
      page.on('dialog', async (dialog) => {
        questions.push(dialog.message());
        await dialog.dismiss();
      });
      await venice.open([{ label, code }]);
      if (click) await (await venice.preview()).locator(click).click();
      const seen = await venice.until((now) => /Stopped, because/.test(everything(now)), 40000);
      const error = everything(seen).slice(everything(seen).indexOf('Stopped, because'));
      expect(error).toContain(place);
      expect(questions).toEqual([expect.stringContaining('busy for 5 seconds')]);
    });
  }

  test('can be kept running, and asks again later', async ({ venice, page }) => {
    const questions = [];
    page.on('dialog', async (dialog) => {
      questions.push(dialog.message());
      if (questions.length === 1) await dialog.accept();
      else await dialog.dismiss();
    });
    await venice.open([{ label: 'js', code: "const end = Date.now() + 8000;\nwhile (Date.now() < end) { Math.random(); }\nconsole.log('finished after all');\nwhile (true) { Math.random(); }" }]);
    const seen = await venice.until((now) => /Stopped, because/.test(now.text), 45000);
    expect(seen.text).toContain('finished after all');
    expect(seen.text).toContain('at line 4');
    expect(questions).toHaveLength(2);
  });
});

test.describe('code that is only busy is left alone', () => {
  test.setTimeout(60000);

  for (const [name, label, code, result, { answers = [], think = 0 } = {}] of busy) {
    test(name, async ({ venice, page }) => {
      const interruptions = [];
      const replies = [...answers];
      page.on('dialog', async (dialog) => {
        if (dialog.type() === 'prompt') {
          await new Promise((resolve) => { setTimeout(resolve, think); });
          return dialog.accept(replies.shift());
        }
        interruptions.push(dialog.message());
        return dialog.dismiss();
      });
      await venice.open([{ label, code }]);
      await venice.until((now) => everything(now).includes(result), 40000);
      expect(interruptions).toEqual([]);
    });
  }
});

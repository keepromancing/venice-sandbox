const { test, expect } = require('../support/venice');
const { code } = require('../snippets/code');
const chat = require('../snippets/chat');

test.describe('starting and stopping previews', () => {
  const ticking = {
    label: 'js',
    code: code`
const out = document.getElementById('app');
out.textContent = '0';
setInterval(() => { out.textContent++; parent.postMessage('tick', '*'); }, 50);`,
  };

  // Counts signs of life from the preview.
  async function ticks(page) {
    return page.evaluate(async () => {
      let count = 0;
      const listen = (event) => { if (event.data === 'tick') count += 1; };
      window.addEventListener('message', listen);
      await new Promise((resolve) => { setTimeout(resolve, 1200); });
      window.removeEventListener('message', listen);
      return count;
    });
  }

  test('a closed preview stops, and starts again when reopened', async ({ venice, page }) => {
    await venice.open([ticking]);
    expect(await ticks(page)).toBeGreaterThan(3);
    await venice.ui('btn-close').click();
    await page.waitForTimeout(200);
    expect(await ticks(page)).toBe(0);
    await venice.ui('launcher').click();
    expect(await ticks(page)).toBeGreaterThan(3);
  });

  test('looking at the code keeps it going, another block stops it', async ({ venice, page }) => {
    await venice.open([ticking, { label: 'python', code: "print('hello there')" }]);
    expect((await venice.look()).block).toContain('[js]');
    await venice.ui('tab-code').click();
    await page.waitForTimeout(600);
    await venice.ui('tab-preview').click();
    expect(Number((await venice.look()).text)).toBeGreaterThan(5);
    await venice.ui('select').selectOption('1');
    await page.waitForTimeout(200);
    expect(await ticks(page)).toBe(0);
    await venice.ui('btn-reload').click();
    expect((await venice.look()).previewing).toBe(false);
  });
});

test.describe('full screen', () => {
  test('fills the window, is remembered, and can be left', async ({ venice, page }) => {
    const size = () => venice.ui('panel').boundingBox();
    const { width, height } = page.viewportSize();
    await venice.open([{ label: 'html', code: '<h1>Full</h1>' }]);
    const small = await size();
    await venice.ui('btn-full').click();
    expect(await size()).toMatchObject({ width, height });
    await expect(venice.ui('launcher')).toBeHidden();
    await venice.ui('btn-close').click();
    await expect(venice.ui('launcher')).toBeVisible();
    await venice.open([{ label: 'html', code: '<h1>Again</h1>' }]);
    expect(await size()).toMatchObject({ width, height });
    await venice.ui('btn-full').click();
    expect(await size()).toEqual(small);
  });
});

test.describe('the list of code blocks', () => {
  const groups = (venice) => venice.ui('select').evaluate((select) => Object.fromEntries(
    Array.from(select.children, (group) => [group.label, Array.from(group.children, (option) => parseInt(option.textContent, 10))])));

  for (const [name, blocks] of [['with labels', chat.blocks], ['without labels', chat.blocks.map(({ code: text }) => ({ code: text }))]]) {
    test(`counts and groups programs, ${name}`, async ({ venice }) => {
      await venice.open(blocks);
      await venice.until((seen) => /Your move/.test(seen.text));
      await expect(venice.ui('launcher')).toHaveText(`◈ Sandbox (${chat.programs.length})`);
      const list = await groups(venice);
      expect(list['Ready to run']).toEqual([...chat.programs].reverse());
      expect(list['Pieces and other code']).toHaveLength(blocks.length - chat.programs.length);
      expect((await venice.look()).block).toMatch(/\[tsx\] Tic-Tac-Toe/);
    });
  }

  test('picks up code that arrives later', async ({ venice }) => {
    await venice.open([{ label: 'html', code: '<h1>First</h1>' }], { panel: false });
    await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (1)');
    await venice.add([{ label: 'html', code: '<h1>Second</h1>' }]);
    await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (2)');
    await venice.ui('launcher').click();
    await venice.until((seen) => /Second/.test(seen.text));
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 738 } });

  test('the button stays clear of the message box', async ({ venice, page }) => {
    const gap = async () => {
      const button = await venice.ui('launcher').boundingBox();
      const box = await page.locator('#box').boundingBox();
      return box.y - (button.y + button.height);
    };
    await venice.open([{ label: 'html', code: '<h1>Hi</h1>' }], { panel: false });
    await expect.poll(gap).toBeGreaterThan(0);
    expect(await gap()).toBeLessThan(40);
    // The box grows as you type.
    await page.evaluate(() => {
      document.querySelector('textarea').style.height = '90px';
      document.getElementById('box').style.height = '142px';
    });
    await expect.poll(gap).toBeGreaterThan(0);
    expect(await gap()).toBeLessThan(40);
  });

  test('a game can be played full screen', async ({ venice }) => {
    await venice.open(chat.blocks);
    await expect(venice.ui('launcher')).toBeHidden();
    await venice.until((seen) => /Your move/.test(seen.text));
    await venice.ui('btn-full').click();
    const preview = await venice.preview();
    await preview.locator('.cell').first().click();
    await expect(preview.locator('.grid')).toHaveText(/X.*O/s);
  });
});

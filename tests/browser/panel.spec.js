const { test, expect } = require('../support/venice');
const { code } = require('../snippets/code');
const chat = require('../snippets/chat');
const { chat: answersOf } = require('../support/answers');
const { unpack } = require('../support/script');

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

test.describe('sharing a program', () => {
  const PLAYER = 'https://keepromancing.github.io/venice-sandbox/app/#';

  test('a computer copies a link with all files in it', async ({ venice }) => {
    await venice.openChat(answersOf('react-vite').answers);
    const link = await venice.copied('btn-share', 'Link copied');
    expect(link.startsWith(PLAYER)).toBe(true);
    const text = unpack(link.slice(PLAYER.length));
    expect(text.match(/^```\w+:.*$/gm)).toEqual(['```jsx:src/main.jsx', '```jsx:src/App.jsx', '```jsx:src/components/Board.jsx', '```jsx:src/components/Square.jsx', '```js:src/utils/winner.js', '```css:src/App.css']);
    await expect(venice.ui('btn-share')).toHaveText('Share');
  });

  test('a phone opens its own menu for that', async ({ venice, page }) => {
    await page.addInitScript(() => {
      const { matchMedia } = window;
      window.matchMedia = (query) => (query === '(pointer: coarse)' ? { matches: true } : matchMedia.call(window, query));
      const share = async (data) => {
        window.shared = data;
        if (window.fails) throw new DOMException('', window.fails);
      };
      Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    });
    await venice.open([{ label: 'html', code: '<title>Bubbles</title>\n<p>Pop!</p>' }]);
    await venice.ui('btn-share').click();
    await expect.poll(() => page.evaluate(() => window.shared?.title)).toBe('Bubbles');
    expect(unpack((await page.evaluate(() => window.shared.url)).slice(PLAYER.length))).toBe('```html\n<title>Bubbles</title>\n<p>Pop!</p>\n```');
    // Closing the menu is fine. If it can't open, the link gets copied.
    await page.evaluate(() => { window.fails = 'AbortError'; window.shared = null; });
    await venice.ui('btn-share').click();
    await expect.poll(() => page.evaluate(() => Boolean(window.shared))).toBe(true);
    await expect(venice.ui('btn-share')).toHaveText('Share');
    await page.evaluate(() => { window.fails = 'NotAllowedError'; });
    expect(await venice.copied('btn-share', 'Link copied')).toContain(PLAYER);
  });

  test('a long link can be made short first', async ({ venice }) => {
    await venice.openChat([...answersOf('drafts-first').answers, 'Something small:\n\n```html\n<p>Short</p>\n```']);
    const [small, game] = await venice.ready();
    await venice.ui('select').selectOption({ label: game });
    await venice.ui('btn-share').click();
    const short = new URL(await venice.ui('btn-short').getAttribute('href'));
    const long = await venice.copied('btn-long', 'Share it anyway');
    expect(long.length).toBeGreaterThan(2000);
    expect(unpack(long.slice(PLAYER.length)).match(/^```\w+:.*$/gm)).toHaveLength(7);
    await expect(venice.ui('choice')).toBeHidden();
    // The other way goes to the page, with the same program.
    expect([short.href.split('?')[0], short.searchParams.get('short'), short.hash]).toEqual([PLAYER.slice(0, -1), 'Tic-Tac-Toe', new URL(long).hash]);
    // Another tap takes the question away, and so does another program.
    await venice.ui('btn-share').click();
    await expect(venice.ui('choice')).toHaveText(new RegExp(`This link has ${long.length.toLocaleString('en')} characters.`));
    await venice.ui('btn-share').click();
    await expect(venice.ui('choice')).toBeHidden();
    await venice.ui('btn-share').click();
    await venice.ui('select').selectOption({ label: small });
    await expect(venice.ui('choice')).toBeHidden();
    expect((await venice.copied('btn-share', 'Link copied')).length).toBeLessThan(200);
  });

  test('only what can run has a link, if it is not too big', async ({ venice }) => {
    await venice.open([{ label: 'python', code: "print('hello there')" }, { label: 'html', code: `<p>Long</p><!-- ${'x'.repeat(200000)} -->` }]);
    await venice.ui('btn-share').click();
    expect((await venice.look()).notice).toContain('too big for a link');
    await venice.ui('select').selectOption('0');
    await expect(venice.ui('btn-share')).toBeHidden();
  });
});

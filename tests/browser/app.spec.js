// The page in app/, which runs the same script on answers that are pasted in
const { test, expect } = require('../support/venice');
const { chat, chats } = require('../support/answers');
const { pack, unpack } = require('../support/script');
const { FIRST_LINK, FIRST_PROGRAM } = require('../snippets/links');

const PAGE = 'https://keepromancing.github.io/venice-sandbox/app/';
const [react] = chat('react-vite').answers;
const [app] = react.split('**src/App.jsx**\n\n')[1].split('\n\n**');

// What was copied in another app, so that no browser asks for permission
async function open(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => window.copied, writeText: async (text) => { window.copied = text; } } });
  });
  await page.goto(PAGE);
  return async (text) => {
    await page.evaluate((copied) => { window.copied = copied; }, text);
    await page.getByRole('button', { name: 'Paste answer' }).click();
  };
}

test('runs a copied answer, and the one after that', async ({ venice, page }) => {
  const paste = await open(page);
  await expect(venice.ui('launcher')).toBeHidden();
  await paste(react);
  await venice.until((seen) => /Next player: X/.test(seen.text) && /\[6 files\] Tic Tac Toe/.test(seen.block));
  await paste(`Only one file changed.\n\n**src/App.jsx**\n\n${app.replace('Next player', 'Up next')}`);
  await venice.until((seen) => /Up next: X/.test(seen.text) && /\[6 files\] Tic Tac Toe/.test(seen.block));
  expect(await venice.ready()).toHaveLength(2);
  // Tapping twice changes nothing.
  await paste(`Only one file changed.\n\n**src/App.jsx**\n\n${app.replace('Next player', 'Up next')}`);
  await expect(page.locator('article')).toHaveCount(2);
});

test('takes what is pasted or typed into the box', async ({ venice, page }) => {
  await open(page);
  await page.locator('#box').evaluate((box, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    const event = new ClipboardEvent('paste', { clipboardData, cancelable: true, bubbles: true });
    if (!event.clipboardData.getData('text/plain')) event.clipboardData.setData('text/plain', text);
    box.dispatchEvent(event);
  }, react);
  await venice.until((seen) => /Next player: X/.test(seen.text));
  await page.locator('#box').fill('```html\n<h1>From the keyboard</h1>\n```');
  await venice.until((seen) => /From the keyboard/.test(seen.text));
  await expect(page.locator('#box')).toHaveValue('');
});

test('says so when nothing can run', async ({ venice, page }) => {
  const paste = await open(page);
  await paste('It looks at every move that is left, and picks the best one.\n\nWant me to explain more?');
  await expect(page.getByRole('status')).toHaveText("There's no code in that. Copy the whole answer.");
  await paste('');
  await expect(page.getByRole('status')).toHaveText('Nothing is copied yet.');
  await expect(page.locator('article')).toHaveCount(0);
  await expect(venice.ui('panel')).toBeHidden();
  await page.evaluate(() => { navigator.clipboard.readText = () => Promise.reject(new Error('no')); });
  await page.getByRole('button', { name: 'Paste answer' }).click();
  await expect(page.getByRole('status')).toContainText('hold the box and choose Paste');
  await expect(page.locator('#box')).toBeFocused();
});

test('keeps answers until they are removed', async ({ venice, page }) => {
  const paste = await open(page);
  await paste(react);
  await paste('```html\n<h1>Another one</h1>\n```');
  await venice.until((seen) => /Another one/.test(seen.text));
  await page.reload();
  await expect(page.locator('article header')).toHaveText([/^Answer 1/, /^Answer 2/]);
  await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (2)');
  await page.getByRole('button', { name: 'Remove' }).nth(1).click();
  await expect(venice.ui('launcher')).toHaveText('◈ Sandbox (1)');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Tap again' }).click();
  await expect(page.getByRole('heading', { name: 'See AI code run' })).toBeVisible();
  await page.reload();
  await expect(page.locator('article')).toHaveCount(0);
});

test('reads code the way different apps copy it', async ({ page }) => {
  const paste = await open(page);
  const found = async (text) => {
    await paste(text);
    return page.locator('article').last().locator('.codeblock').evaluateAll((blocks) => blocks.map((block) => [block.querySelector('span').textContent, block.querySelector('code').textContent]));
  };
  expect(await found('One:\n```jsx:src/App.jsx\nconst a = 1;\n```\nTwo:\n~~~css\np { color: red; }\n~~~')).toEqual([['jsx:src/App.jsx', 'const a = 1;'], ['css', 'p { color: red; }']]);
  expect(await found('```js title="src/game.js"\nlet n = 1;\n```')).toEqual([['js:src/game.js', 'let n = 1;']]);
  expect(await found('1. First:\n\n   ```js\n   if (a) {\n     b();\n   }\n   ```\n2. Then run it.')).toEqual([['js', 'if (a) {\n  b();\n}']]);
  expect(await found('````markdown\n```js\nlet n = 1;\n```\n````')).toEqual([['markdown', '```js\nlet n = 1;\n```']]);
  expect(await found('Cut off:\r\n```html\r\n<p>Hi')).toEqual([['html', '<p>Hi']]);
  expect(await found("const box = document.body;\n\nbox.textContent = 'Only the code';")).toEqual([['text', "const box = document.body;\n\nbox.textContent = 'Only the code';"]]);
});

test('an answer goes in as text, not as HTML', async ({ venice, page }) => {
  const paste = await open(page);
  await paste('<img src="x" onerror="window.hit = true"> goes above <b>this</b>:\n```html\n<h1>Safe</h1>\n<script>try { parent.document.title = "hit"; } catch { document.body.append(" and sound"); }</script>\n```');
  await venice.until((seen) => /Safe\s+and sound/.test(seen.text));
  await expect(page.locator('article p')).toContainText('<img src="x" onerror="window.hit = true">');
  expect(await page.evaluate(() => [window.hit, document.title, document.querySelectorAll('article img, article b').length])).toEqual([undefined, 'Code Sandbox', 0]);
});

test('takes what other apps share, and opens without a connection', async ({ venice, page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome puts a web page into the share menu.');
  await page.goto(PAGE);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Android sends a form, with the text in a field or as a file.
  const share = (name, text) => Promise.all([page.waitForEvent('load'), page.evaluate(([field, value]) => {
    const form = Object.assign(document.createElement('form'), { method: 'post', enctype: 'multipart/form-data', action: 'share' });
    const input = document.createElement(field === 'files' ? 'input' : 'textarea');
    input.name = field;
    if (field === 'files') {
      input.type = 'file';
      const files = new DataTransfer();
      files.items.add(new File([value], 'answer.md', { type: 'text/markdown' }));
      input.files = files.files;
    } else input.value = value;
    form.append(input);
    document.body.append(form);
    form.submit();
  }, [name, text])]);
  await share('text', react);
  await venice.until((seen) => /Next player: X/.test(seen.text));
  expect(page.url()).toBe(PAGE);
  await share('files', '```html\n<h1>From a file</h1>\n```');
  await venice.until((seen) => /From a file/.test(seen.text));
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('article')).toHaveCount(2);
  await venice.ui('launcher').click();
  await venice.until((seen) => /From a file/.test(seen.text));
});

test.describe('links with a program in them', () => {
  test('open the program on its own', async ({ venice, page }) => {
    const paste = await open(page);
    await paste('```html\n<h1>My own page</h1>\n```');
    await venice.until((seen) => /My own page/.test(seen.text));
    // In a tab that already has the page, only the part behind the # changes.
    await Promise.all([page.waitForEvent('load'), page.evaluate((link) => { location.hash = link; }, FIRST_LINK)]);
    await venice.until((seen) => /Frohe Weihnachten, 2026! 🎄/.test(seen.text) && /\[3 files\] Snow globe/.test(seen.block) && !seen.log.length);
    await (await venice.preview()).getByRole('button', { name: 'Shake it' }).click();
    await venice.until((seen) => /Shaken 1 times/.test(seen.text));
    await expect(page).toHaveTitle('Snow globe – Code Sandbox');
    await expect(page.locator('article header')).toHaveText(['The code']);
    await expect(page.locator('footer')).toContainText('Someone sent you this program as a link.');
    await expect(page.locator('#box')).toBeHidden();
    // It can be passed on, and it doesn't mix with what was pasted here.
    expect(await venice.copied('btn-share', 'Link copied')).toBe(`${PAGE}#${FIRST_LINK}`);
    await venice.ui('btn-close').click();
    await page.getByRole('link', { name: 'Run code from your own AI chat' }).click();
    await expect(page.locator('article header')).toHaveText([/^Answer 1/]);
    await expect(page.locator('article')).toContainText('My own page');
  });

  test('come out the same in every browser', async ({ page }) => {
    await page.goto(PAGE);
    const text = chats.flatMap(({ answers }) => answers).join('\n').slice(0, 60000);
    const unpacked = await page.evaluate((link) => document.getElementById('venice-sandbox-host').unpack(link), pack(text));
    expect(unpacked === text).toBe(true);
    expect(unpack(FIRST_LINK)).toBe(FIRST_PROGRAM);
  });

  test('say so if a part of them is missing', async ({ venice, page }) => {
    await page.goto(`${PAGE}#${FIRST_LINK.slice(0, 200)}`);
    await expect(page.getByRole('status')).toContainText('A part of this link is missing.');
    await expect(venice.ui('panel')).toBeHidden();
    await expect(page.locator('#box')).toBeVisible();
  });

  test('can be pasted in, with the message around them', async ({ venice, page }) => {
    const paste = await open(page);
    await Promise.all([page.waitForEvent('load'), paste(`Look what I made: ${PAGE}#${FIRST_LINK} It's a snow globe.`)]);
    await venice.until((seen) => /Shaken 0 times/.test(seen.text));
    await expect(page.locator('article')).toHaveCount(1);
  });
});

// Programs that were saved under a name. The stand-in for GitHub has one, and takes more.
test.describe('short links', () => {
  // The tests share that stand-in, so each needs its own name.
  const newTitle = () => `Quick game ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const nameOf = (title) => title.toLowerCase().replaceAll(' ', '-');
  const status = (page) => page.getByRole('status');
  const ready = (page) => page.getByRole('heading', { name: 'Your link is ready' });
  const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

  // The page would load itself again if only the part behind the # changed.
  async function visit(page, address) {
    await page.goto('about:blank');
    await page.goto(PAGE + address);
  }

  async function openForm(page) {
    const [form] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Save on GitHub' }).click()]);
    await expect(form.locator('input')).toHaveValue(/^app\/programs\/.+\.txt$/);
    return form;
  }

  async function commit(form) {
    await form.getByRole('button', { name: 'Commit changes' }).click();
    await expect(form.locator('body')).toHaveText('Saved');
    await form.close();
  }

  test('open the program with that name', async ({ venice, page }) => {
    await visit(page, '#Snow-Globe');
    await venice.until((seen) => /Shaken 0 times/.test(seen.text) && /\[3 files\] Snow globe/.test(seen.block));
    await expect(page).toHaveTitle('Snow globe – Code Sandbox');
    await expect(page.locator('footer')).toContainText('Someone sent you this program as a link.');
    expect(await venice.copied('btn-share', 'Link copied')).toBe(`${PAGE}#snow-globe`);
  });

  test('say so if there is no such program, or no connection', async ({ venice, page }) => {
    await visit(page, '#snow-glob');
    await expect(status(page)).toContainText('There\'s no program called "snow-glob".');
    await expect(page.locator('#box')).toBeVisible();
    await expect(venice.ui('launcher')).toBeHidden();
    await page.addInitScript(() => { window.fetch = () => Promise.reject(new TypeError('no connection')); });
    await visit(page, '#snow-globe');
    await expect(status(page)).toContainText("couldn't be loaded");
  });

  test('are made with the form that GitHub has for new files', async ({ venice, page }) => {
    await open(page);
    const title = newTitle();
    const name = nameOf(title);
    const packed = pack(`\`\`\`html\n<title>${title}</title>\n<h1>Go!</h1>\n\`\`\``);
    const address = `?short=${encodeURIComponent(title)}#${packed}`;
    await visit(page, address);
    await expect(page.locator('#address')).toHaveText(`${PAGE.slice(8)}#${name}`);
    await expect(venice.ui('launcher')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Copy program' })).toBeHidden();
    const form = await openForm(page);
    await expect(form.locator('input')).toHaveValue(`app/programs/${name}.txt`);
    await expect(form.locator('textarea')).toHaveValue(packed);
    // Coming back too early does no harm.
    await comeBack(page);
    await expect(status(page)).toContainText('Waiting for GitHub.');
    await commit(form);
    await comeBack(page);
    await expect(ready(page)).toBeVisible();
    await page.getByRole('button', { name: 'Share the link' }).click();
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
    expect(await page.evaluate(() => window.copied)).toBe(`${PAGE}#${name}`);
    await visit(page, `#${name}`);
    await venice.until((seen) => /Go!/.test(seen.text));

    // It's only saved once. Another program needs another name.
    await visit(page, address);
    await expect(ready(page)).toBeVisible();
    await expect(page.locator('#link')).toHaveText(`${PAGE.slice(8)}#${name}`);
    await visit(page, `?short=${encodeURIComponent(title)}#${pack('```html\n<h1>Another one</h1>\n```')}`);
    await expect(page.locator('#word')).toHaveValue(`${name}-2`);
    await page.locator('#word').fill(title);
    await expect(status(page)).toHaveText('Another program has this name.');
    await expect(page.getByRole('link', { name: 'Save on GitHub' })).toBeHidden();
  });

  test('a program that is too long for the form gets copied, and can have another name', async ({ page }) => {
    await open(page);
    const title = newTitle();
    const packed = pack(`${title}\n${chats.flatMap(({ answers }) => answers).join('\n').slice(0, 60000)}`);
    expect(packed.length).toBeGreaterThan(8000);
    await visit(page, `?short=${encodeURIComponent(title)}#${packed}`);
    await page.getByRole('button', { name: 'Copy program' }).click();
    expect(await page.evaluate(() => window.copied)).toBe(packed);
    const form = await openForm(page);
    await expect(form.locator('textarea')).toHaveValue('');
    await form.locator('textarea').fill(packed);
    await form.locator('input').fill(`app/programs/${nameOf(title)}-long.txt`);
    await commit(form);
    await comeBack(page);
    await expect(ready(page)).toBeVisible();
    await expect(page.locator('#link')).toHaveText(`${PAGE.slice(8)}#${nameOf(title)}-long`);
  });

  test('do without the list of names if GitHub was asked too often', async ({ page }) => {
    await page.addInitScript(() => {
      const { fetch } = window;
      window.fetch = (url, options) => (String(url).startsWith('https://api.github.com/') ? Promise.resolve(new Response('{}', { status: 403 })) : fetch(url, options));
    });
    const title = newTitle();
    await visit(page, `?short=${encodeURIComponent(title)}#${pack(title)}`);
    await commit(await openForm(page));
    await comeBack(page);
    await expect(ready(page)).toBeVisible();
    await expect(page.locator('#link')).toHaveText(`${PAGE.slice(8)}#${nameOf(title)}`);
  });
});

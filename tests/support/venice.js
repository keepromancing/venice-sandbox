// Opens the userscript on a stand-in for venice.ai (see stand-in.js) and reads what it shows.
const { test: base, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { toHtml } = require('./answers');

const ROOT = path.join(__dirname, '..', '..');
const USERSCRIPT = fs.readFileSync(path.join(ROOT, 'venice-sandbox.user.js'), 'utf8');

class Venice {
  constructor(page) {
    this.page = page;
  }

  // Puts code blocks into a chat, starts the userscript and opens its panel.
  async open(blocks, options) {
    await this.page.goto('https://venice.ai/chat');
    await this.add(blocks);
    await this.start(options);
  }

  // The same with whole answers, including the text around their code
  async openChat(answers, { layout, labels, thinking, ...options } = {}) {
    await this.page.goto('https://venice.ai/chat');
    await this.write(answers, { layout, labels, thinking });
    await this.start(options);
  }

  async write(answers, options) {
    await this.page.evaluate((html) => { document.getElementById('chat').innerHTML = html; }, toHtml(answers, options));
  }

  async start({ panel = true, script = USERSCRIPT } = {}) {
    await this.page.addScriptTag({ content: script });
    if (panel) await this.ui('launcher').click();
  }

  async add(blocks) {
    await this.page.evaluate((list) => {
      for (const { label, code } of list) {
        const pre = document.createElement('pre');
        const element = document.createElement('code');
        if (label) element.className = `language-${label}`;
        element.textContent = code;
        pre.append(element);
        document.getElementById('chat').append(pre);
      }
    }, blocks);
  }

  // A button or other part of the panel
  ui(id) {
    return this.page.locator(`#${id}`);
  }

  // The programs in the list, newest first, or another part of it
  ready(label = 'Ready to run') {
    return this.ui('select').evaluate((select, group) => Array.from(select.options)
      .filter(({ parentElement }) => parentElement === select || parentElement.label === group).map((option) => option.textContent), label);
  }

  // Presses a button, and returns what that puts on the clipboard.
  async copied(button, done = 'Copied') {
    await this.page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copied = text; } } });
    });
    await this.ui(button).click();
    await expect(this.ui(button)).toHaveText(done);
    return this.page.evaluate(() => window.copied);
  }

  // The preview that is running now
  async preview() {
    const find = () => this.page.frames().find((frame) => frame !== this.page.mainFrame());
    await expect.poll(() => Boolean(find())).toBe(true);
    return find();
  }

  async look() {
    const seen = await this.page.evaluate(() => {
      const get = (id) => document.getElementById('venice-sandbox-host').shadowRoot.getElementById(id);
      const selected = get('select').selectedOptions[0];
      return {
        block: selected ? selected.textContent : '',
        previewing: !get('frame').hidden,
        notice: get('notice').hidden ? '' : get('notice').textContent,
        log: get('console').hidden ? [] : Array.from(get('console').children, (row) => row.textContent),
        text: '',
        root: '',
      };
    });
    if (seen.previewing) {
      try {
        Object.assign(seen, await (await this.preview()).evaluate(() => ({
          text: document.body ? document.body.innerText : '',
          root: document.getElementById('root') ? document.getElementById('root').innerText : '',
        })));
      } catch { /* the preview was just replaced by a new one */ }
    }
    return seen;
  }

  // Waits until things look right, and returns what they looked like then.
  async until(looksRight, timeout = 10000) {
    const end = Date.now() + timeout;
    let seen;
    do {
      seen = await this.look();
      if (looksRight(seen)) return seen;
      await this.page.waitForTimeout(100);
    } while (Date.now() < end);
    throw new Error(`It never looked right. In the end it was:\n${JSON.stringify(seen, null, 2).slice(0, 3000)}`);
  }
}

const test = base.extend({
  venice: async ({ page }, use) => use(new Venice(page)),
});

module.exports = { test, expect, USERSCRIPT, ROOT };

// Opens the userscript on a stand-in for venice.ai (see stand-in.js) and reads what it shows.
const { test: base, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const USERSCRIPT = fs.readFileSync(path.join(ROOT, 'venice-sandbox.user.js'), 'utf8');

class Venice {
  constructor(page) {
    this.page = page;
  }

  // Puts code blocks into a chat, starts the userscript and opens its panel.
  async open(blocks, { panel = true, script = USERSCRIPT } = {}) {
    await this.page.goto('https://venice.ai/chat');
    await this.add(blocks);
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

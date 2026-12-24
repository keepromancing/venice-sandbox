const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { test, expect, USERSCRIPT, ROOT } = require('../support/venice');
const { inPreview } = require('../support/script');
const { devDependencies } = require('../../package.json');

const versionOf = (script) => /^\/\/ @version\s+(\d+\.\d+\.\d+)$/m.exec(script)[1].split('.').map(Number);

test('starts with a header that userscript managers accept', () => {
  expect(USERSCRIPT.startsWith('// ==UserScript==\n')).toBe(true);
  const header = USERSCRIPT.slice(0, USERSCRIPT.indexOf('// ==/UserScript=='));
  expect(header).toMatch(/^\/\/ @name\s+\S/m);
  expect(header).toMatch(/^\/\/ @match\s+https:\/\/venice\.ai\/\*$/m);
  expect(versionOf(USERSCRIPT)).toHaveLength(3);
});

test('a changed script has a higher version than main', () => {
  let released;
  try {
    released = execFileSync('git', ['show', 'origin/main:venice-sandbox.user.js'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e7, stdio: 'pipe' });
  } catch {
    test.skip(true, 'main is not available here');
  }
  if (released === USERSCRIPT) return;
  const [now, before] = [versionOf(USERSCRIPT), versionOf(released)];
  const first = now.findIndex((part, i) => part !== before[i]);
  expect(first >= 0 && now[first] > before[first], `@version has to go up from ${before.join('.')}, or Violentmonkey won't install the change`).toBe(true);
});

test('the page for apps asks for this version of the script', () => {
  const page = fs.readFileSync(path.join(ROOT, 'app', 'index.html'), 'utf8');
  expect(page).toContain(`src="../venice-sandbox.user.js?v=${versionOf(USERSCRIPT).join('.')}"`);
});

test('the libraries previews load are the versions tested here', () => {
  const used = [...USERSCRIPT.matchAll(/https:\/\/unpkg\.com\/((?:@[^/]+\/)?[^/@]+)@([\d.]+)\//g)];
  expect(used.map(([, name]) => name)).toEqual(['react', 'react-dom', '@babel/standalone']);
  for (const [, name, version] of used) expect(devDependencies[name]).toBe(version);
});

// The only test that goes online: a preview is only as good as the links it depends on.
test('the links to those libraries still work', async () => {
  test.skip(!process.env.CI, 'only checked on GitHub');
  const links = USERSCRIPT.match(/https:\/\/(?:unpkg\.com|cdn\.tailwindcss\.com)\/[^"'`\s]+/g);
  expect(links).toHaveLength(4);
  for (const link of links) {
    await expect(async () => {
      const response = await fetch(link);
      expect(response.status, link).toBe(200);
      expect(response.headers.get('content-type'), link).toMatch(/javascript/);
      if (link.includes('unpkg.com')) expect(response.headers.get('access-control-allow-origin'), link).toBe('*');
    }).toPass({ timeout: 20000 });
  }
});

// They are copied into the page, inside a script tag.
test('functions that run in the preview can be put into a page', () => {
  for (const [name, run] of Object.entries(inPreview)) expect(String(run), name).not.toMatch(/<\/script|<!--/i);
});

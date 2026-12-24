const { defineConfig } = require('@playwright/test');

const onGitHub = Boolean(process.env.CI);
const PORT = 8917;

module.exports = defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: onGitHub,
  retries: onGitHub ? 1 : 0,
  workers: onGitHub ? 4 : undefined,
  timeout: 30000,
  reporter: onGitHub ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  // Everything the browsers ask for is answered by the stand-in, never by the real sites.
  webServer: { command: 'node tests/support/stand-in.js', port: PORT, env: { PORT: String(PORT) } },
  use: {
    viewport: { width: 1200, height: 900 },
    proxy: { server: `http://127.0.0.1:${PORT}` },
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'logic', testDir: 'tests/logic' },
    { name: 'chrome', testDir: 'tests/browser', use: { browserName: 'chromium', launchOptions: { args: ['--ignore-certificate-errors'] } } },
    { name: 'firefox', testDir: 'tests/browser', use: { browserName: 'firefox' } },
    // The page in app/ has to work for everybody who gets a link, so that one also runs in Safari's engine.
    { name: 'safari', testDir: 'tests/browser', testMatch: 'app.spec.js', use: { browserName: 'webkit' } },
  ],
});

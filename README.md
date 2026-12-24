# Venice Live Code Sandbox

[![Tests](https://github.com/keepromancing/venice-sandbox/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/keepromancing/venice-sandbox/actions/workflows/tests.yml)

A userscript that adds a live preview to the code blocks on [venice.ai](https://venice.ai). Ask Venice for a small app or game, tap **Sandbox**, and it runs right there in a panel.

## Install

You need a userscript manager. It was tested with [Violentmonkey](https://violentmonkey.github.io/) in Firefox.

1. In that browser, open [venice-sandbox.user.js](https://raw.githubusercontent.com/keepromancing/venice-sandbox/main/venice-sandbox.user.js).
2. Tap **Install**, then reload Venice.

If you see plain code instead of an install page, open Violentmonkey, tap **+**, then **Install from URL**, and paste the link.

## Update

Tap the update icon next to the script in Violentmonkey, or open the link again. Violentmonkey also checks on its own, once a day by default.

## Go back to an older version

Open one of these links and install it over the current one. It stays on that version until you open the main link again.

- [1.3.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/a78f82398cb2690f6f81c30c409345bb2f2b5da2/venice-sandbox.user.js)
- [1.2.2](https://raw.githubusercontent.com/keepromancing/venice-sandbox/7d63b7893dacc9af9158f30368081eda9f88c392/venice-sandbox.user.js)
- [1.2.1](https://raw.githubusercontent.com/keepromancing/venice-sandbox/fe5f82740ea4a8b37de7238266e2da8f6d4e8612/venice-sandbox.user.js)
- [1.2.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/e4df2c00222c59048f8acf4baddca6b82bf0640c/venice-sandbox.user.js)

## What it can preview

- HTML, SVG and CSS
- JavaScript, with its console output
- React in a single file, as JSX or TypeScript (TSX), with or without Tailwind classes
- Small Node programs that ask questions in a terminal

Other packages, and code split over several files, won't run. The preview says so instead of staying blank.

## When something breaks

If a preview shows an error, a red **Copy error** button appears. It copies a message with the error and the lines around it. Paste that into the chat, and Venice can fix its own mistake.

## Good to know

- Previews run in a locked-down frame. They can't read the Venice page, your account or its stored data.
- Previews can reach the internet.
- React previews download React and Babel from unpkg.com, and Tailwind from cdn.tailwindcss.com.
- If a preview gets stuck, for example in an endless loop, it asks after five seconds whether to keep running. In Firefox the whole Venice tab waits until then. This doesn't cover one-line recursive functions, web workers, or pages that bring their own Babel.

## Changing the script

- Raise `@version` with every change. Violentmonkey ignores an update without a higher number.
- `main` is what gets installed, so try a change on a branch first.
- GitHub tests every push in Chrome and Firefox. A pull request shows the result as a green tick or a red cross. To run a test yourself: `npm install`, `npx playwright install chromium firefox`, then for example `npx playwright test tests/browser/logging.spec.js`.

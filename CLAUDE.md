# Working on this repo

`venice-sandbox.user.js` is the product: one file, no build step, no dependencies.

`app/` is a page that runs that same file on answers that are pasted in, for apps where userscripts can't run. GitHub Pages serves it from `main`, so a merge is live there after a few minutes. It also opens the links from **Share**, which have a whole program behind the `#`. It has no previews of its own. It only puts answers on the page with the marks that the script looks for (`PAGE`), so keep those two in step. `.nojekyll` has to stay: without it, GitHub tries to build the sample chats and fails.

Short links have the name of a program behind the `#`. The owner saves those programs on GitHub, straight on `main`, as `app/programs/NAME.txt` with the text that a long link has. **Never change, rename or delete these files**, because people have links to them. Pushes with nothing else in them don't start the tests.

Everything else here tests these two.

## Tests run on GitHub, not by hand

- Every push runs the whole suite in Chrome and Firefox, and `app.spec.js` also in Safari's engine (`.github/workflows/tests.yml`). Push the branch, wait for that run, and read its result once.
- **Don't run the whole suite yourself**, and don't rerun it to be sure. While working on one thing, run only the tests for it, for example `npx playwright test tests/browser/logging.spec.js --project=chrome`.
- The result: `gh api repos/keepromancing/venice-sandbox/commits/<sha>/check-runs`. What failed and why: `gh api repos/keepromancing/venice-sandbox/check-runs/<id>/annotations`.
- New behaviour gets a test in the file it belongs to. Snippets go in `tests/snippets/`.
- `tests/snippets/projects/` has whole answers in Markdown, one chat per file, with the projects that should be found in them on top (`tests/support/answers.js` explains the format). When a real chat goes wrong, add it there first.

## Changes

- `main` is what people install, and Violentmonkey updates from it by itself. Never push to it. Build on a branch, open a pull request, and leave merging to the owner.
- Raise `@version` with every change to the script, or nobody gets it. The same number goes behind the `?v=` in `app/index.html`, or browsers could put an old script into a new page. Tests check both.
- Some functions run inside the preview, not on Venice's page: the sections "console output", "a brake for code that never stops" and "module runner", and those marked "Runs in the preview". `buildDoc()` copies their source into the preview, so they can only use each other and the browser's own functions. Keep closing script tags and HTML comment openers out of them.
- **Links that people have sent have to open forever.** So `makeGuesser()`, `pack()`, `unpack()` and `TYPICAL_CODE` can never change, not even a little. `tests/snippets/links.js` has a link that shows if they did. Something better needs another mark at the end of its links, next to the old way.
- `findProjects()` decides which blocks belong together. It never relies on one sign alone, because file names and language labels can each be missing. Judge by what a file asks for and offers.
- What the script knows about Venice's page is in `PAGE`: where a message begins, which parts of it can be folded away, and where the language of a block is written. The model's thinking is one of those parts. Folded away, its drafts are still on the page.

## What the tests can't see

They use a stand-in for venice.ai (`tests/support/stand-in.js`). How the script sits on the real page, and on a phone, has to be checked there.

The `venice` layout in `tests/support/answers.js` is built like the real page was on December 24, 2026. Should Venice change it, the owner can install `tests/support/page-outline.user.js` for a minute. It adds a button that copies how the page is built, without any text from the chat.

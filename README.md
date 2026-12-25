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

- [1.6.1](https://raw.githubusercontent.com/keepromancing/venice-sandbox/c01492f7236aa00bc6d7f74e786c3ae44109699b/venice-sandbox.user.js)
- [1.6.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/1bff460a7e529724543fb0ed63921f9f6d3fb6d0/venice-sandbox.user.js)
- [1.5.1](https://raw.githubusercontent.com/keepromancing/venice-sandbox/80950163ee1c50514a7df5c5ea6fefdbfab8183e/venice-sandbox.user.js)
- [1.5.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/d91de1e575d7645d86269673b098c411d2e57234/venice-sandbox.user.js)
- [1.4.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/6261ef239f10719a5febd326b927e2165f1ae37e/venice-sandbox.user.js)
- [1.3.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/a78f82398cb2690f6f81c30c409345bb2f2b5da2/venice-sandbox.user.js)
- [1.2.2](https://raw.githubusercontent.com/keepromancing/venice-sandbox/7d63b7893dacc9af9158f30368081eda9f88c392/venice-sandbox.user.js)
- [1.2.1](https://raw.githubusercontent.com/keepromancing/venice-sandbox/fe5f82740ea4a8b37de7238266e2da8f6d4e8612/venice-sandbox.user.js)
- [1.2.0](https://raw.githubusercontent.com/keepromancing/venice-sandbox/e4df2c00222c59048f8acf4baddca6b82bf0640c/venice-sandbox.user.js)

## For the Venice app and other AI apps

Scripts like this only run in a browser. For apps, there's a page that runs the same previews: https://keepromancing.github.io/venice-sandbox/app/

1. Copy an answer in the app.
2. Open the page and tap **Paste answer**.

Paste later answers the same way. If one only has the files that changed, the others stay as they were.

To get the page on your home screen, open it in Chrome and choose **Add to Home screen**, then **Install**. Then it's in Android's share menu, too. What you paste stays on your device.

## Share a program

**Share** makes a link with the whole program in it. Whoever opens it can use the program right away, on a phone or a computer, without this script or a Venice account.

- Nothing is uploaded. The program is in the link itself, behind the `#`, and browsers don't send that part to the server. Anybody who has the link can see the code.
- A link stays the way it is. If you change the program, share it again.
- Links get long: about 1,300 letters for a game with 170 lines, and 3,900 for one with 550. If an app cuts one off, the page says that a part is missing.

When a link has more than 2,000 letters, **Share** also offers **Make it short**. The program is then saved in this repository, in `app/programs/`, and the link only has its name, like `keepromancing.github.io/venice-sandbox/app/#tic-tac-toe`. A page takes you to GitHub, where everything is filled in and you confirm it.

- Only the owner of this repository can save programs in it.
- Everybody can see what is saved there, and names are easy to guess. If a program is private, share the long link or the file from **Save .html**.
- To delete a program, open its file on GitHub and choose **Delete file** in the ⋯ menu. A few minutes later, its link stops working.

## What it can preview

- HTML, SVG and CSS
- JavaScript, with its console output
- React, as JSX or TypeScript (TSX), with or without Tailwind classes
- Projects in several files: a page with its styles and scripts, React split into components, JavaScript or TypeScript modules, and small sites with several pages
- Small Node programs that ask questions in a terminal

Other packages, like icon or chart libraries for React, won't run. The preview says so instead of staying blank.

## Projects in several files

When an answer has several files, the list shows them as one project, like **2–4. [3 files] To-Do List**. The numbers are the code blocks it's made of. The single files are still in the list, under **Pieces and other code**.

- File names help, but it works without them. The script looks at what each file asks for and what the others offer.
- If a later answer only sends the file it changed, that gives a new version of the project with the other files as they were.
- If an answer only sends a few CSS rules, they are added to the stylesheet. New lines for an `index.ts` that only passes on other files are added, too. Other lines for a page or a script can't be put in. The preview tells you, and you can ask Venice for the complete file.
- Models that think first often write drafts while they do. Those are at the end of the list, under **Drafts from the thinking**, and never get into a project.
- **Code** shows all files, and **Copy** copies them with their names.
- **Save .html** makes one file that works on its own.

## When something breaks

If a preview shows an error, a red **Copy error** button appears. It copies a message with the error, the file it's in and the lines around it. Paste that into the chat, and Venice can fix its own mistake.

## Good to know

- Previews run in a locked-down frame. They can't read the Venice page, your account or its stored data.
- Previews can reach the internet.
- React previews download React and Babel from unpkg.com, and Tailwind from cdn.tailwindcss.com. Projects with modules need Babel too.
- If a preview gets stuck, for example in an endless loop, it asks after five seconds whether to keep running. In Firefox the whole Venice tab waits until then. This doesn't cover one-line recursive functions, web workers, or pages that bring their own Babel.

## Changing the script

- Raise `@version` with every change. Violentmonkey ignores an update without a higher number.
- `main` is what gets installed, so try a change on a branch first.
- GitHub tests every push in Chrome and Firefox, and the page for apps in Safari's engine, too. A pull request shows the result as a green tick or a red cross. To run a test yourself: `npm install`, `npx playwright install chromium firefox`, then for example `npx playwright test tests/browser/logging.spec.js`.

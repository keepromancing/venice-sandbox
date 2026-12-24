project: 1 index.html, 2 style.css, 3 js/main.js, 4 js/state.js, 5 js/ui.js
---
Here's a clicker game with ES modules, no build step needed.

**index.html**
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Clicker</title>
  <link rel="stylesheet" href="style.css">
  <script type="module" src="js/main.js"></script>
</head>
<body>
  <h1>Clicker</h1>
  <p id="score"></p>
  <button id="click">Click me</button>
</body>
</html>
```

**style.css**
```css
#score { font-size: 32px; color: rgb(5, 6, 7); }
```

**js/main.js**
```js
import { score, addPoints } from './state.js';
import { render } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
  render(score);
  document.getElementById('click').addEventListener('click', () => {
    addPoints(5);
    render(score);
  });
});
```

**js/state.js**
```js
export let score = 0;

export function addPoints(n) {
  score += n;
}
```

**js/ui.js**
```js
const el = document.getElementById('score');

export const render = (score) => {
  el.textContent = `Score: ${score}`;
};
```

Because these are modules, serve the folder with `npx serve` rather than opening the file directly.

project: 1 index.html, 2 style.css, 3 script.js
project: 1 index.html, 2 style.css, 4 script.js
---
```html
<!DOCTYPE html>
<html>
<head><title>Timer</title><link rel="stylesheet" href="style.css"></head>
<body>
  <p id="time">0</p>
  <button id="start">Start</button><button id="stop">Stop</button>
  <script src="script.js"></script>
</body>
</html>
```

```css
#time { font-size: 50px; }
#start, #stop { padding: 6px; }
```

```js
let seconds = 0;
let timer = null;
const time = document.getElementById('time');

function tick() {
  seconds++;
  time.textContent = secnds;
}

document.getElementById('start').addEventListener('click', () => {
  tick();
  timer = setInterval(tick, 1000);
});

document.getElementById('stop').addEventListener('click', () => clearInterval(timer));
```
=====
You're right, sorry about that! There was a typo on line 7: `secnds` should be `seconds`. Here is the complete fixed file:

```js
let seconds = 0;
let timer = null;
const time = document.getElementById('time');

function tick() {
  seconds++;
  time.textContent = seconds;
}

document.getElementById('start').addEventListener('click', () => {
  tick();
  timer = setInterval(tick, 1000);
});

document.getElementById('stop').addEventListener('click', () => clearInterval(timer));
```

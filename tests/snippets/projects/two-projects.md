project: 1 index.html, 2 style.css, 3 script.js
project: 4 index.html, 5 style.css, 6 script.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Notes</title><link rel="stylesheet" href="style.css"></head>
<body><textarea id="note"></textarea><p id="length">0</p><script src="script.js"></script></body>
</html>
```
**style.css**
```css
#note { width: 200px; }
#length { color: rgb(1, 0, 0); }
```
**script.js**
```js
const note = document.getElementById('note');
note.addEventListener('input', () => { document.getElementById('length').textContent = note.value.length; });
```
=====
Sure, here's a calculator.

**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Calculator</title><link rel="stylesheet" href="style.css"></head>
<body><div class="display">0</div><div class="keys"><button>1</button><button>+</button><button>2</button><button>=</button></div><script src="script.js"></script></body>
</html>
```
**style.css**
```css
.display { color: rgb(2, 0, 0); font: 30px monospace; }
.keys { display: grid; }
```
**script.js**
```js
const display = document.querySelector('.display');
let sum = '';
document.querySelectorAll('.keys button').forEach((key) => {
  key.addEventListener('click', () => {
    if (key.textContent === '=') sum = String(sum.split('+').reduce((a, b) => a + Number(b), 0));
    else sum += key.textContent;
    display.textContent = sum;
  });
});
```

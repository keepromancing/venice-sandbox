project: 1 index.html, 2 script.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<body>
  <h1 id="title">Hello</h1>
  <input id="name"><button id="greet">Greet</button><button id="clear">Clear</button>
  <script src="script.js"></script>
</body>
</html>
```

**script.js**
```js
const title = document.getElementById('title');
const nameInput = document.getElementById('name');

function greet() {
  title.textContent = `Hello ${nameInput.value}`;
}

function clear() {
  nameInput.value = '';
  title.textContent = 'Hello';
}

document.getElementById('greet').addEventListener('click', greet);
document.getElementById('clear').addEventListener('click', clear);
```
=====
In `script.js`, replace the `greet` function with this one:

```js
function greet() {
  title.textContent = `Good morning ${nameInput.value}!`;
}
```

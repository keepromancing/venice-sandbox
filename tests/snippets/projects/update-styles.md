project: 1 index.html, 2 style.css, 3 script.js
project: 1 index.html, 3 script.js, 4 style.css
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Dice</title><link rel="stylesheet" href="style.css"></head>
<body>
  <div class="dice" id="dice">1</div>
  <button class="roll" id="roll">Roll</button>
  <script src="script.js"></script>
</body>
</html>
```

**style.css**
```css
body { background: rgb(255, 255, 255); color: rgb(0, 0, 0); }
.dice { font-size: 60px; }
.roll { padding: 8px; }
```

**script.js**
```js
const dice = document.getElementById('dice');
document.getElementById('roll').addEventListener('click', () => {
  dice.textContent = 6;
});
```
=====
Here's a dark version. Only `style.css` changes:

```css
body { background: rgb(18, 18, 18); color: rgb(240, 240, 240); }
.dice { font-size: 60px; text-shadow: 0 0 10px white; }
.roll { padding: 8px; background: #333; color: white; }
```

Replace the old file and reload.

project: 1 style.css, 2 game.js, 3 index.html
---
First the styles (`style.css`):

```css
canvas { border: 3px solid rgb(9, 9, 9); }
.score { font-size: 20px; }
```

Then the logic, in `game.js`:

```js
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
let score = 0;

function draw() {
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, 40, 40);
  score += 10;
  document.querySelector('.score').textContent = `Score: ${score}`;
}

draw();
```

Finally, link `style.css` and `game.js` in `index.html`:

```html
<!DOCTYPE html>
<html>
<head><title>Blocks</title><link rel="stylesheet" href="style.css"></head>
<body>
  <canvas width="200" height="100"></canvas>
  <div class="score"></div>
  <script src="game.js"></script>
</body>
</html>
```

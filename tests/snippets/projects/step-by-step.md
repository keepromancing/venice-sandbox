project: 1 index.html, 2 script.js, 3 script.js (part 2), 4 script.js (part 3)
---
### Step 1: the page

```html
<!DOCTYPE html>
<html>
<head><title>Snake</title></head>
<body>
  <canvas id="board" width="200" height="200"></canvas>
  <p id="score"></p>
  <script src="script.js"></script>
</body>
</html>
```

### Step 2: set up the canvas

```js
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const CELL = 20;
```

### Step 3: the snake

```js
let snake = [{ x: 2, y: 2 }, { x: 1, y: 2 }];

function drawSnake() {
  ctx.fillStyle = 'green';
  snake.forEach(({ x, y }) => ctx.fillRect(x * CELL, y * CELL, CELL, CELL));
}
```

### Step 4: the loop

```js
let score = 0;

function loop() {
  drawSnake();
  score += snake.length;
  document.getElementById('score').textContent = `Length ${snake.length}, score ${score}`;
}

loop();
```

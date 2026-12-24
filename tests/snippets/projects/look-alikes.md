project: 1 index.html, 2 main.js, 3 modules/square.js, 4 modules/circle.js
---
Each shape gets its own module with the same functions.

```html
<!DOCTYPE html>
<html>
<head><title>Shapes</title><script type="module" src="main.js"></script></head>
<body><pre id="out"></pre></body>
</html>
```

```js
import { name as squareName, area as squareArea } from './modules/square.js';
import { name as circleName, area as circleArea } from './modules/circle.js';

document.getElementById('out').textContent = `${squareName}: ${squareArea(3)}\n${circleName}: ${circleArea(3)}`;
```

The square:

```js
export const name = 'square';

export function area(size) {
  return size * size;
}
```

The circle:

```js
export const name = 'circle';

export function area(size) {
  return Math.round(size * size * Math.PI);
}
```

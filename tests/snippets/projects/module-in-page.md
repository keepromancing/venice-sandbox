project: 1 index.html, 2 engine.js
---
```html
<!DOCTYPE html>
<html>
<head><title>Engine</title></head>
<body>
  <div id="stage"></div>
  <script type="module">
    import { Engine } from './engine.js';

    const engine = new Engine(document.getElementById('stage'));
    engine.start();
  </script>
</body>
</html>
```

```js
// engine.js
export class Engine {
  constructor(stage) {
    this.stage = stage;
  }

  start() {
    this.stage.textContent = 'Engine running';
  }
}
```

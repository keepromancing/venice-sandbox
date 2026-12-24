none
---
Here's the whole thing in one file:

```html
<!DOCTYPE html>
<html>
<head>
  <title>Stopwatch</title>
  <style>
    body { font-family: sans-serif; text-align: center; }
    .time { font-size: 64px; }
    .controls button { margin: 4px; }
  </style>
</head>
<body>
  <div class="time">0.0</div>
  <div class="controls"><button id="start">Start</button><button id="reset">Reset</button></div>
  <script>
    const time = document.querySelector('.time');
    let elapsed = 0, timer = null;
    function start() {
      if (timer) return;
      timer = setInterval(() => { elapsed += 0.1; time.textContent = elapsed.toFixed(1); }, 100);
    }
    function reset() { clearInterval(timer); timer = null; elapsed = 0; time.textContent = '0.0'; }
    document.getElementById('start').onclick = start;
    document.getElementById('reset').onclick = reset;
  </script>
</body>
</html>
```

### How it works

The timer runs ten times a second:

```js
timer = setInterval(() => { elapsed += 0.1; time.textContent = elapsed.toFixed(1); }, 100);
```

To make the numbers larger, change this rule:

```css
.time { font-size: 96px; }
```

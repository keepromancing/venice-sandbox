project: 1 index.html, 2 styles.css, 3 app.js
---
Sure! Here is a counter with separate files:

```html
<!-- index.html -->
<!DOCTYPE html>
<html>
<head>
    <title>Counter</title>
    <link rel="stylesheet" type="text/css" href="./styles.css" />
    <script src="./app.js" defer></script>
</head>
<body>
    <h1>Counter</h1>
    <p id="value">0</p>
    <button onclick="change(1)">+</button>
    <button onclick="change(-1)">-</button>
</body>
</html>
```

```css
/* styles.css */
#value {
    font-size: 48px;
    color: rgb(200, 0, 0);
}
```

```js
// app.js
const value = document.getElementById('value');
let count = 5;

function change(by) {
    count += by;
    value.textContent = count;
}

change(0);
```

project: 1 index.html, 2 styles.css, 3 script.js
---
**HTML**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Color Flipper</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main>
    <h2>Background: <span class="color">white</span></h2>
    <button class="btn" id="flip">Flip</button>
  </main>
  <script src="script.js"></script>
</body>
</html>
```

**CSS**

```css
.btn {
  padding: 10px 20px;
  border: 2px solid black;
  color: rgb(0, 0, 200);
}

.color {
  font-weight: bold;
}
```

**JavaScript**

```javascript
const colors = ['green', 'red', 'tomato'];
const btn = document.getElementById('flip');
const color = document.querySelector('.color');
let next = 0;

btn.addEventListener('click', function () {
  document.body.style.backgroundColor = colors[next];
  color.textContent = colors[next];
  next = (next + 1) % colors.length;
});
```

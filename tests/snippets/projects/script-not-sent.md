project: 1 index.html, 2 script.js
project: 3 index.html, 4 style.css
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Shopping list</title></head>
<body><ul id="groceries"></ul><button id="more">More</button><script src="script.js"></script></body>
</html>
```

**script.js**
```js
document.getElementById('more').addEventListener('click', () => {
  document.getElementById('groceries').append('Bread ');
});
```
=====
And here's the start of your portfolio page.

**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Portfolio</title><link rel="stylesheet" href="style.css"></head>
<body><header class="hero">Hi, I'm Mo</header><script src="script.js"></script></body>
</html>
```

**style.css**
```css
.hero { color: rgb(40, 0, 40); }
```

We can add `script.js` later.

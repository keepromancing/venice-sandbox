project: 1 index.html, 2 about.html, 3 css/style.css, 4 js/main.js
---
Here's a small two-page site.

`index.html`
```html
<!DOCTYPE html>
<html>
<head><title>Home</title><link rel="stylesheet" href="css/style.css"></head>
<body>
  <nav><a class="link" href="index.html">Home</a> <a class="link" href="about.html">About</a></nav>
  <h1>Welcome home</h1>
  <footer id="year"></footer>
  <script src="js/main.js"></script>
</body>
</html>
```

`about.html`
```html
<!DOCTYPE html>
<html>
<head><title>About</title><link rel="stylesheet" href="css/style.css"></head>
<body>
  <nav><a class="link" href="index.html">Home</a> <a class="link" href="about.html">About</a></nav>
  <h1>About us</h1>
  <footer id="year"></footer>
  <script src="js/main.js"></script>
</body>
</html>
```

`css/style.css`
```css
.link { color: rgb(7, 7, 7); }
```

`js/main.js`
```js
document.getElementById('year').textContent = '© 2026';
```

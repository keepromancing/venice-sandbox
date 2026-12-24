project: 1 index.html, 2 styles.css, 3 app.js
---
### 1. index.html
```html
<!DOCTYPE html>
<html>
<head><title>Weather</title><link rel="stylesheet" href="style.css"></head>
<body><div class="weather" id="weather">Loading…</div><script src="script.js"></script></body>
</html>
```
### 2. styles.css
```css
.weather { color: rgb(0, 0, 120); }
```
### 3. app.js
```js
document.getElementById('weather').textContent = 'Sunny, 21°';
```

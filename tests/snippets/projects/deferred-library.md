project: 1 index.html, 2 script.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head>
  <title>Sorted</title>
  <script defer src="https://unpkg.com/lodash@4.17.21/lodash.min.js"></script>
  <script defer src="script.js"></script>
</head>
<body>
  <p id="out"></p>
</body>
</html>
```

**script.js**
```js
document.getElementById('out').textContent = _.sortBy([3, 1, 2]).join(' < ');
```

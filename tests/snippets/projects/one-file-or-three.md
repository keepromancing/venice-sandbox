project: 2 index.html, 3 style.css, 4 script.js
---
You can do this in one file or in three.

## Option 1: a single file

```html
<!DOCTYPE html>
<html>
<head>
  <title>Greeting</title>
  <style>
    .hello { color: rgb(10, 0, 0); }
  </style>
</head>
<body>
  <p class="hello" id="hello">Single</p>
  <script>
    document.getElementById('hello').textContent += ' file';
  </script>
</body>
</html>
```

## Option 2: separate files

`index.html`

```html
<!DOCTYPE html>
<html>
<head>
  <title>Greeting</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <p class="hello" id="hello">Separate</p>
  <script src="script.js"></script>
</body>
</html>
```

`style.css`

```css
.hello { color: rgb(20, 0, 0); }
```

`script.js`

```js
document.getElementById('hello').textContent += ' files';
```

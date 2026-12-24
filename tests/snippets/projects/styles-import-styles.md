project: 1 index.html, 2 css/main.css, 3 css/colors.css
---
`index.html`
```html
<!DOCTYPE html>
<html>
<head>
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'">
  <title>Themes</title>
  <link rel="stylesheet" href="css/main.css">
</head>
<body><p class="note">Themed</p></body>
</html>
```

`css/main.css`
```css
@import url("colors.css");

.note { color: var(--note); }
```

`css/colors.css`
```css
:root { --note: rgb(70, 0, 0); }
```

project: 1 index.html, 2 style.css
project: 1 index.html, 2 style.css, 3 style.css (added)
---
`index.html`:
```html
<!DOCTYPE html>
<html>
<head><title>Card</title><link rel="stylesheet" href="style.css"></head>
<body>
  <article class="card"><h2 class="name">Ada</h2><p class="bio">Mathematician</p><a class="more" href="#">More</a></article>
</body>
</html>
```

`style.css`:
```css
.card { padding: 20px; border: 1px solid #ddd; }
.name { color: rgb(1, 1, 1); }
.bio { color: rgb(90, 90, 90); }
.more { text-decoration: none; }
```
=====
To make the name stand out, add this to the end of `style.css`:

```css
.name {
  color: rgb(255, 0, 255);
}
```

project: 1 index.html, 2 style.css, 3 script.js
---
Here's a neon button you can drop into CodePen.

HTML:
```html
<div class="wrap">
  <button class="neon" id="go">Press me</button>
  <p id="out">Not pressed</p>
</div>
```

CSS:
```css
.neon {
  color: rgb(3, 233, 244);
  text-transform: uppercase;
}
.neon:hover { background: #03e9f4; }
```

JS:
```js
document.querySelector('#go').addEventListener('click', () => {
  document.querySelector('#out').textContent = 'Pressed';
});
```

project: 1 style.css, 2 script.js
---
`style.css`
```css
.tile { color: rgb(33, 0, 33); }
.tile.on { background: gold; }
```

`script.js`
```js
for (let i = 1; i <= 3; i++) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  tile.textContent = `Tile ${i}`;
  tile.onclick = () => tile.classList.toggle('on');
  document.body.appendChild(tile);
}
```

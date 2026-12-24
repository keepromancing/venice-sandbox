project: 1 index.html, 2 data.json, 3 app.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Products</title></head>
<body>
  <ul id="products"></ul>
  <script src="app.js"></script>
</body>
</html>
```

**data.json**
```json
{ "products": [{ "name": "Mug", "price": 9 }, { "name": "Tee", "price": 19 }] }
```

**app.js**
```js
async function load() {
  const response = await fetch('./data.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { products } = await response.json();
  document.getElementById('products').innerHTML = products.map((p) => `<li>${p.name}: $${p.price}</li>`).join('');
}

load();
```

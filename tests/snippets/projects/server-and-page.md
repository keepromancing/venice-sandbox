project: 2 public/index.html, 3 public/style.css, 4 public/client.js
---
**server.js**
```js
const express = require('express');
const app = express();
app.use(express.static('public'));
app.get('/api/time', (req, res) => res.json({ time: Date.now() }));
app.listen(3000);
```

**public/index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Clock</title><link rel="stylesheet" href="/style.css"></head>
<body><h1 class="clock">--:--</h1><script src="/client.js"></script></body>
</html>
```

**public/style.css**
```css
.clock { color: rgb(0, 50, 50); }
```

**public/client.js**
```js
document.querySelector('.clock').textContent = '12:00';
```

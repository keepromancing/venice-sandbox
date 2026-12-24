project: 1 public/index.html, 2 src/index.js, 3 src/App.js
---
`public/index.html`:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>My shop</title>
  </head>
  <body>
    <noscript>You need to enable JavaScript to run this app.</noscript>
    <div id="root"></div>
  </body>
</html>
```

`src/index.js`:

```javascript
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
```

`src/App.js`:

```javascript
import React, { useState } from 'react';

function App() {
  const [items, setItems] = useState(1);
  return <button onClick={() => setItems(items + 1)}>{items} in cart</button>;
}

export default App;
```

project: 1 index.html, 2 app.jsx
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head>
  <title>No build</title>
  <script crossorigin src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone@7.29.9/babel.min.js"></script>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel" src="app.jsx"></script>
</body>
</html>
```

**app.jsx**
```jsx
const { useState } = React;

function App() {
  const [n, setN] = useState(1);
  return <button onClick={() => setN(n * 2)}>n is {n}</button>;
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
```

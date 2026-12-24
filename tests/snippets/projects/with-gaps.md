project: 1 App.jsx, 2 Counter.jsx
---
**App.jsx**
```jsx
import Counter from './Counter';

export default function App() {
  return (
    <main>
      <h1>Counters</h1>
      <Counter step={1} />
      <Counter step={10} />
    </main>
  );
}
```

**Counter.jsx**
```jsx
import { useState } from 'react';

export default function Counter({ step }) {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + step)}>{n}</button>;
}
```
=====
Add a reset button in `Counter.jsx`:

```jsx
export default function Counter({ step }) {
  // ... existing code
  return (
    <>
      <button onClick={() => setN(n + step)}>{n}</button>
      <button onClick={() => setN(0)}>Reset</button>
    </>
  );
}
```

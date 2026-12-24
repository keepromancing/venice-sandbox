project: 1 src/App.jsx, 2 src/Clock.jsx
---
```jsx:src/App.jsx
import Clock from './Clock';

export default function App() {
  return <Clock hour={9} />;
}
```

```jsx:src/Clock.jsx
export default function Clock({ hour }) {
  return <time>{String(hour).padStart(2, '0')}:00</time>;
}
```

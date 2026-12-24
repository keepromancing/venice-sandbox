project: 1 App.jsx, 2 Header.jsx, 3 helpers.js
---
```jsx
// App.jsx
import { Header } from './Header';
import shout from './helpers';

export default function App() {
  return <Header title={shout('mixed up')} />;
}
```

```jsx
// Header.jsx
export default function Header({ title }) {
  return <h1>{title}</h1>;
}
```

```js
// helpers.js
export const shout = (text) => text.toUpperCase() + '!';
```

project: 1 App.jsx, 2 utils/dates.js
---
Create `App.jsx`:

```jsx
import { formatDate } from './utils/dates';

export default function App() {
  return <p>Due {formatDate('2026-12-24')}</p>;
}
```

And a small helper:

```js
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(text) {
  const [, month, day] = text.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}
```

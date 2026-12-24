project: 1 App.jsx, 2 List.jsx
project: 2 List.jsx, 3 Search.jsx, 4 App.jsx
project: 3 Search.jsx, 4 App.jsx, 5 List.jsx
---
**App.jsx**
```jsx
import List from './List';

const FRUIT = ['apple', 'banana', 'cherry'];

export default function App() {
  return <List items={FRUIT} />;
}
```

**List.jsx**
```jsx
export default function List({ items }) {
  return <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}
```
=====
Let's add a search box. Create a new file, **Search.jsx**:

```jsx
export default function Search({ value, onChange }) {
  return <input aria-label="search" value={value} onChange={(e) => onChange(e.target.value)} />;
}
```

And use it in **App.jsx**:

```jsx
import { useState } from 'react';
import List from './List';
import Search from './Search';

const FRUIT = ['apple', 'banana', 'cherry'];

export default function App() {
  const [query, setQuery] = useState('an');
  return (
    <>
      <Search value={query} onChange={setQuery} />
      <List items={FRUIT.filter((fruit) => fruit.includes(query))} />
    </>
  );
}
```

`List.jsx` stays the same.
=====
Here is `List.jsx` with a message for when nothing is found:

```jsx
export default function List({ items }) {
  if (!items.length) return <p>Nothing found</p>;
  return <ul>{items.map((item) => <li key={item}>{item.toUpperCase()}</li>)}</ul>;
}
```

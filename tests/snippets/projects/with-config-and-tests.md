project: 2 src/App.jsx, 3 src/sum.js
---
`package.json`
```json
{ "name": "sums", "scripts": { "test": "vitest" }, "dependencies": { "react": "^18.3.1" } }
```

`src/App.jsx`
```jsx
import { sum } from './sum';

export default function App() {
  return <p>1 + 2 = {sum(1, 2)}</p>;
}
```

`src/sum.js`
```js
export const sum = (a, b) => a + b;
```

`src/App.test.jsx`
```jsx
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import App from './App';

test('adds', () => {
  render(<App />);
  expect(screen.getByText('1 + 2 = 3')).toBeTruthy();
});
```

project: 1 src/context/ThemeContext.jsx, 2 src/components/Toolbar.jsx, 3 src/components/index.js, 4 src/App.jsx, 5 src/index.js, 6 src/index.css
---
**src/context/ThemeContext.jsx**
```jsx
import { createContext, useContext, useState } from 'react';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('light');
  const toggle = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));
  return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
```

**src/components/Toolbar.jsx**
```jsx
import { useTheme } from '../context/ThemeContext';

export default function Toolbar() {
  const { theme, toggle } = useTheme();
  return <button onClick={toggle}>Theme: {theme}</button>;
}
```

**src/components/index.js**
```js
export { default as Toolbar } from './Toolbar';
```

**src/App.jsx**
```jsx
import { ThemeProvider } from './context/ThemeContext';
import { Toolbar } from './components';

function App() {
  return (
    <ThemeProvider>
      <Toolbar />
    </ThemeProvider>
  );
}

export default App;
```

**src/index.js**
```js
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const root = createRoot(document.getElementById('root'));
root.render(<App />);
```

**src/index.css**
```css
button { color: rgb(0, 0, 77); }
```

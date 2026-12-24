project: 1 App.jsx, 2 Card.jsx, 3 Card.module.css, 4 Panel.jsx, 5 Panel.module.css
---
**App.jsx**
```jsx
import Card from './Card';
import Panel from './Panel';

export default function App() {
  return (
    <>
      <Card />
      <Panel open />
    </>
  );
}
```

**Card.jsx**
```jsx
import styles from './Card.module.css';

export default function Card() {
  return <div className={styles.box}>card</div>;
}
```

**Card.module.css**
```css
.box { color: rgb(11, 0, 0); }
```

**Panel.jsx**
```jsx
import styles from './Panel.module.css';

export default function Panel({ open }) {
  return <div className={`${styles.box} ${open ? styles['is-open'] : ''}`}>panel</div>;
}
```

**Panel.module.css**
```css
.box { color: rgb(0, 11, 0); }
.box.is-open { padding-left: 1.5em; background: url(data:image/png;base64,AA==); }
:global(.dark) .box:hover { color: white; }
```

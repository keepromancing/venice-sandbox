project: 1 Badge.jsx, 2 Badge.css
---
Here's a reusable badge:

```jsx
import React from 'react';
import './Badge.css';

const Badge = ({ label = 'New', tone = 'info' }) => (
  <span className={`badge badge--${tone}`}>{label}</span>
);

export default Badge;
```

```css
.badge {
  padding: 2px 8px;
  border-radius: 999px;
}

.badge--info {
  color: rgb(0, 0, 99);
}
```

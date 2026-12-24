none
---
As plain HTML:

```html
<!DOCTYPE html>
<html><head><title>Like</title></head>
<body><button onclick="this.textContent = 'Liked'">Like</button></body></html>
```

As a React component:

```jsx
import { useState } from 'react';

export default function Like() {
  const [liked, setLiked] = useState(false);
  return <button onClick={() => setLiked(true)}>{liked ? 'Liked' : 'Like'}</button>;
}
```

Or in Python with Flask:

```python
from flask import Flask
app = Flask(__name__)
```

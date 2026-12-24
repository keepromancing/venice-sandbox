project: 1 index.html, 2 main.js, 3 parent.js, 4 child.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Family</title></head>
<body><p id="out"></p><script type="module" src="main.js"></script></body>
</html>
```

**main.js**
```js
import { Parent } from './parent.js';

const settings = await Promise.resolve({ name: 'Ada' });
document.getElementById('out').textContent = new Parent(settings.name).children().join(', ');
```

**parent.js**
```js
import { Child } from './child.js';

export class Parent {
  constructor(name) { this.name = name; }
  children() { return [new Child(this, 1), new Child(this, 2)].map(String); }
}
```

**child.js**
```js
import { Parent } from './parent.js';

export class Child {
  constructor(parent, n) {
    if (!(parent instanceof Parent)) throw new Error('not a parent');
    this.parent = parent;
    this.n = n;
  }
  toString() { return `${this.parent.name} ${this.n}`; }
}
```

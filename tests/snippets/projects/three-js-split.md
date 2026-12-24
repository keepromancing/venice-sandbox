project: 1 index.html, 2 src/main.js, 3 src/world.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>World</title>
<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.180.0/build/three.module.js" } }</script>
</head>
<body>
<pre id="info">loading</pre>
<script type="module" src="./src/main.js"></script>
</body>
</html>
```

**src/main.js**
```js
import { Vector3 } from 'three';
import World from './world.js';

const world = new World();
world.add(new Vector3(3, 4, 0));
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('info').textContent = world.describe();
});
```

**src/world.js**
```js
import * as THREE from 'three';

export default class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.points = [];
  }

  add(point) {
    this.points.push(point);
  }

  describe() {
    return `${this.scene.type}: ${this.points.map((p) => p.length())}`;
  }
}
```

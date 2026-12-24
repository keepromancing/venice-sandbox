project: 1 index.html, 2 style.css, 3 main.js
---
Three.js can be loaded straight from a CDN with an import map.

`index.html`
```html
<!DOCTYPE html>
<html>
<head>
  <title>Vectors</title>
  <link rel="stylesheet" href="./style.css">
  <script type="importmap">
  {
    "imports": {
      "three": "https://unpkg.com/three@0.180.0/build/three.module.js",
      "three/addons/": "https://unpkg.com/three@0.180.0/examples/jsm/"
    }
  }
  </script>
</head>
<body>
  <pre id="info"></pre>
  <script type="module" src="./main.js"></script>
</body>
</html>
```

`style.css`
```css
body { margin: 0; background: rgb(17, 17, 17); color: white; }
```

`main.js`
```js
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = new THREE.Vector3(1, 2, 2);
const merged = mergeGeometries([new THREE.BoxGeometry(), new THREE.BoxGeometry()]);

document.getElementById('info').textContent = `length ${v.length()}, ${merged.attributes.position.count} points`;
```

project: 1 index.html, 2 player.js, 3 enemy.js, 4 game.js
---
**index.html**
```html
<!DOCTYPE html>
<html>
<head><title>Arena</title></head>
<body>
  <pre id="log"></pre>
  <script src="player.js"></script>
  <script src="enemy.js"></script>
  <script src="game.js"></script>
</body>
</html>
```

**player.js**
```js
class Player {
  constructor(name) { this.name = name; this.hp = 10; }
}
```

**enemy.js**
```js
class Enemy extends Player {
  attack(target) { target.hp -= 3; return `${this.name} hits ${target.name}: ${target.hp} hp left`; }
}
```

**game.js**
```js
const hero = new Player('Hero');
const orc = new Enemy('Orc');
document.getElementById('log').textContent = orc.attack(hero);
```

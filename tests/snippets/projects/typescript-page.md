project: 1 index.html, 2 src/main.ts, 3 src/game.ts, 4 src/style.css
---
**index.html**
```html
<!doctype html>
<html lang="en">
  <head><title>Guess</title></head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

**src/main.ts**
```ts
import './style.css';
import { Game, type Guess } from './game';

const game = new Game(7);
const app = document.querySelector<HTMLDivElement>('#app')!;

app.innerHTML = `<h1>Guess the number</h1><button id="try">Try 7</button><p class="result"></p>`;

document.getElementById('try')!.addEventListener('click', () => {
  const guess: Guess = game.check(7);
  (app.querySelector('.result') as HTMLElement).textContent = guess.correct ? 'Correct!' : 'Nope';
});
```

**src/game.ts**
```ts
export interface Guess { value: number; correct: boolean }

export class Game {
  constructor(private readonly secret: number) {}

  check(value: number): Guess {
    return { value, correct: value === this.secret };
  }
}
```

**src/style.css**
```css
.result { color: rgb(0, 80, 0); }
```

project: 1 types.ts, 2 hooks/useCountdown.ts, 3 components/Timer.tsx, 4 App.tsx
---
I'd break this into a hook, a presentational component and the app itself.

```ts
export interface TimerState {
  seconds: number;
  running: boolean;
}

export const START = 10;
```

The hook owns the state:

```ts
import { useCallback, useState } from 'react';
import { START } from '../types';
import type { TimerState } from '../types';

export function useCountdown() {
  const [state, setState] = useState<TimerState>({ seconds: START, running: false });

  const tick = useCallback(() => {
    setState((s) => ({ seconds: Math.max(0, s.seconds - 1), running: true }));
  }, []);

  return { ...state, tick };
}
```

The component only draws:

```tsx
type Props = { seconds: number; onTick: () => void };

const Timer: React.FC<Props> = ({ seconds, onTick }) => (
  <section>
    <output>{seconds}s left</output>
    <button onClick={onTick}>Tick</button>
  </section>
);

export default Timer;
```

And everything together:

```tsx
import Timer from './components/Timer';
import { useCountdown } from './hooks/useCountdown';

export default function App() {
  const { seconds, tick } = useCountdown();
  return <Timer seconds={seconds} onTick={tick} />;
}
```

project: 1 app/globals.css, 3 app/page.tsx, 4 components/Counter.tsx, 5 lib/format.ts
---
### `app/globals.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --accent: rgb(10, 20, 30);
}

body {
  color: var(--accent);
}
```

### `app/layout.tsx`

```tsx
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = { title: 'Counter' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
```

### `app/page.tsx`

```tsx
import Counter from '@/components/Counter';

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Counter start={3} />
    </main>
  );
}
```

### `components/Counter.tsx`

```tsx
'use client';

import { useState } from 'react';
import { format } from '@/lib/format';

export default function Counter({ start }: { start: number }) {
  const [count, setCount] = useState(start);
  return (
    <button className="rounded bg-blue-500 px-4 py-2" onClick={() => setCount((c) => c + 1)}>
      {format(count)}
    </button>
  );
}
```

### `lib/format.ts`

```ts
export const format = (n: number): string => `Count: ${n.toFixed(1)}`;
```

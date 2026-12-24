project: 1 src/data/questions.json, 2 src/Quiz.jsx
---
Put the questions in `src/data/questions.json`:

```json
[
  { "question": "2 + 2?", "answers": ["3", "4"], "correct": 1 },
  { "question": "Capital of France?", "answers": ["Paris", "Rome"], "correct": 0 }
]
```

And the component in `src/Quiz.jsx`:

```jsx
import { useState } from 'react';
import questions from './data/questions.json';

export default function Quiz() {
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const current = questions[step];
  if (!current) return <h2>Score: {score} / {questions.length}</h2>;
  return (
    <div>
      <h2>{current.question}</h2>
      {current.answers.map((text, i) => (
        <button key={text} onClick={() => { if (i === current.correct) setScore(score + 1); setStep(step + 1); }}>{text}</button>
      ))}
    </div>
  );
}
```

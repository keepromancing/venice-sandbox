project: 1 src/account.ts, 2 src/index.ts
---
**src/account.ts**
```ts
export class Account {
  private balance = 0;

  deposit(amount: number): void {
    this.balance += amount;
  }

  get total(): number {
    return this.balance;
  }
}
```

**src/index.ts**
```ts
import { Account } from './account';

const account = new Account();
account.deposit(50);
account.deposit(25);
console.log(`Balance: ${account.total}`);
```

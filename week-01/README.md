## Before - Double Debit (Naive Version, No Lock)

Conditions: MackBook Air, Docker Compose, typeORM connection pool of 10 connections,
k6 `shared-iterations` 1,000VUs x 1,000 requests.
p95 mostly measures waiting for a connection from the pool : they serve
to compare variants against each other, not to evaluate absolute performance.

| Metric                     | e2e (1 000 x 1, balance 100) | k6 (1 000 x 10, balance 1 000) |
| -------------------------- | ---------------------------- | ------------------------------ |
| Success (expected <= 100)  | 109                          | 109                            |
| Final source balance       | -9.0000                      | -90.0000                       |
| Total sum (expected 2,000) | -                            | 2,000.0000                     |
| RPS / p95                  | -                            | 83.9 /s / ... s                |

Cause: the balance check is performed on a value read without a lock.
Up to (pool size - 1) concurrent transactions pass the check
on an already stale balance.

## After - Pessimistic Lock (SELECT ... FOR UPDATE)

| Metric               | e2e              | k6               |
| -------------------- | ---------------- | ---------------- |
| Success              | 100 (10/10 runs) | 100              |
| Final source balance | 0.0000           | 0.0000           |
| Total sum            | -                | 2,000.0000       |
| RPS / p95            | -                | 88.6 /s / 9.09 s |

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

## Pessimistic / Optimistic Comparison

Same k6 scenario (1,000 concurrent transfers of 10, balance 1,000),
same session (10-min gap), TypeORM connection pool of 10 connections.

| Variant                                          | Successes | Source Balance | Sum   | RPS     | p95    |
| ------------------------------------------------ | --------- | -------------- | ----- | ------- | ------ |
| Pessimistic (`SELECT ... FOR UPDATE`)            | 100       | 0.0000         | 2,000 | 42.1 /s | 21.9 s |
| Optimistic (`WHERE version = ?`, max 20 retries) | 100       | 0.0000         | 2,000 | 44.7 /s | 14.5 s |

E2E tests (1,000 x 10 runs): 0 inconsistencies for both variants.

Takeaway: comparable throughput, better latency in optimistic. In pessimistic mode,
a transaction waiting for the lock holds its connection from the pool; in
optimistic mode, it releases it during its backoff delay before retrying.

Limitations: k6, the API, and PostgreSQL run on the same machine (MacBook Air).
Pessimistic throughput ranged from 42 to 88 RPS across sessions, and k6 notes it
struggles to sign up 1,000 VUs. Only comparisons within the same session are meaningful.

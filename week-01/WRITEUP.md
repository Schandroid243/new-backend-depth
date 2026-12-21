# Week 01 - Writeup

## Problem

In the absence of locking or atomic state transitions, concurrent requests may read an
identical initial balance, satisfy the sufficiency check independently, and commit their
debits. This causes a double-spend condition on the same balance, overdrawing the account a critical financial issue.

## Options

To prevent the race condition and avoid double-spending, I evaluated three concurrency
control strategies:

Pessimistic locking: The first transaction acquires a lock on the record as soon as it reads the balance. Other transactions on the same account wait until the lock is released before reading, checking funds, and debiting the account.

Optimistic locking: Transactions are not blocked on read. All concurrent transactions read the balance along with a version number (or timestamp), and UPDATE ... WHERE version = ? commits its update first succeeds. The others detect a version conflict, re-read the updated balance, re-verify sufficient funds, and retry.

Serializable isolation: I delegate concurrency control to the DBMS (such as PostgreSQL) to guarantee that concurrent transactions produce the same outcome as if executed sequentially, rolling back transactions that cause serialization conflicts.

## Trade-offs

Pessimistic locking: Reduces throughput and slows down concurrent access when multiple requests target the same account. It also introduces a risk of prolonged lock contention if a transaction stalls (for example due to a slow client or a dropped connection) without proper lock or statement timeouts.

Optimistic locking: Becomes expensive under high contention due to repeated retries, extra reads, and failed write attempts.

Serializable isolation: Shifts conflict detection overhead onto the database engine and requires the API or client to handle conflict errors (such as 409 or serialization failure code "40001") with explicit retry logic. Tried 3 times, got 87 out of 1,000 clients (8,7%) received a 409.

Takeaway: With pessimistic and optimistic locking, more of the coordination and retry complexity lives at the application/API layer, whereas with Serializable, the database engine absorbs most of the concurrency-detection overhead.

## Decision

In this specific case, I'd go with pessimistic locking. Under heavy contention on a single account, it had the best throughput (72.2 RPS) and lowest p95(12.8s), with no 409 conflicts for clients: waiting for a row lock is cheaper than replaying a transaction. I'd switch to optimistic locking if conflicts became rare for example, many accounts with little contention each because it never blocks readers and avoids holding locks.

## Numbers

| Strategy     | Successes (max 100) | Rejected (422) | Conflicts (409) | Source balance | RPS    | p95     |
| ------------ | ------------------- | -------------- | --------------- | -------------- | ------ | ------- |
| Naive        | **109**             | 891            | 0               | **-90.0000**   | 40.5/s | 18.55 s |
| Pessimistic  | 100                 | 900            | 0               | 0.0000         | 72.2/s | 12.83 s |
| Optimistic   | 100                 | 900            | 0               | 0.0000         | 44.9/s | 21.38 s |
| Serializable | 100                 | 813            | 87              | 0.0000         | 57.8/s | 14.85 s |

All four runs were taken in the same session, one after the other (2026-12-13, 12:39–12:42), with the active strategy checked in the API logs before each run.

## Idempotency

**Problem.** A client sends a transfer, the response is lost (timeout, dropped connection), and the client retries. Without protection, the same transfer runs twice.

**Decision.** `POST /transfers` accepts an optional `Idempotency-Key` header. The key is inserted in the same transaction as the transfer, with `INSERT ... ON CONFLICT (key) DO NOTHING`. Checking for the key and then inserting it would repeat this week's bug: two concurrent requests would both see no key and both run. Instead, concurrent requests wait on the unique index until the first one commits, then return its stored response. If the transfer fails or the server crashes, the key rolls back with it, so a retry runs cleanly.

**Results.** Same key and same body: same response, one debit. Same key and a different body: 422. 50 concurrent requests with the same key: exactly one debit. All three tests turn red when idempotency is bypassed. Limits are listed in the README.

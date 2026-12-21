# Week 01 — Double debit under concurrency

Goal: reproduce a double-debit bug on `POST /transfers`, prove it with numbers, then fix it with three different concurrency-control strategies and compare them.

## The bug

The naive transfer reads the source balance, checks it, then debits it:

```
SELECT balance FROM accounts WHERE id = :from;   -- no lock
-- check: balance >= amount (in application code)
UPDATE accounts SET balance = balance - :amount WHERE id = :from;
```

Under concurrency, several transactions read the same balance before any of them commits. They all pass the check, and they all debit. With a connection pool of 10, up to 9 transfers can slip past a balance that only covers one.

## Strategies

All strategies live in `TransfersService` and are selected with `TRANSFER_LOCKING`. An unknown value makes the API fail at startup.

| Strategy     | `TRANSFER_LOCKING`      | How it works                                                                                                                                                                                          |
| ------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Naive        | `naive`                 | Plain read, check, relative `UPDATE`. Reproduces the bug. Refused when `NODE_ENV=production`.                                                                                                         |
| Pessimistic  | `pessimistic` (default) | `SELECT ... FOR UPDATE` on both accounts, locked in sorted id order to avoid deadlocks.                                                                                                               |
| Optimistic   | `optimistic`            | `version` column. `UPDATE ... WHERE version = :read_version`, 0 rows affected = conflict. Retried up to 20 times with jitter, then `409 Conflict`.                                                    |
| Serializable | `serializable`          | Plain reads and updates inside a `SERIALIZABLE` transaction. PostgreSQL aborts conflicting transactions with `40001`. Retried up to 3 times with exponential backoff and jitter, then `409 Conflict`. |

## Before / after

### Load test (k6)

Scenario: 1,000 concurrent transfers of 10 from an account holding 1,000. At most 100 can succeed. The total across both accounts must stay at 2,000.

All four runs were taken in the same session, one after the other (2026-12-13, 12:39–12:42), with the active strategy checked in the API logs before each run.

| Strategy     | Successes (max 100) | Rejected (422) | Conflicts (409) | Source balance | Total | Inconsistencies                      | RPS    | p95     |
| ------------ | ------------------- | -------------- | --------------- | -------------- | ----- | ------------------------------------ | ------ | ------- |
| Naive        | **109**             | 891            | 0               | **-90.0000**   | 2,000 | **9 extra debits, negative balance** | 40.5/s | 18.55 s |
| Pessimistic  | 100                 | 900            | 0               | 0.0000         | 2,000 | 0                                    | 72.2/s | 12.83 s |
| Optimistic   | 100                 | 900            | 0               | 0.0000         | 2,000 | 0                                    | 44.9/s | 21.38 s |
| Serializable | 100                 | 813            | 87              | 0.0000         | 2,000 | 0                                    | 57.8/s | 14.85 s |

The total stays at 2,000 even in the naive run: the `UPDATE`s are relative (`balance - :amount`), so no credit is lost. The bug shows up as extra successful debits and a negative balance.

### e2e test (Vitest)

`test/transfers-concurrency.e2e-spec.ts`: 1,000 parallel transfers of 1 from an account holding 100, repeated 10 times. The test asserts invariants that hold for every correct strategy:

- source balance never negative
- at most 100 successes
- no 5xx
- every response is 201, 409 or 422
- amount debited = successes × amount
- amount credited = amount debited

| Strategy     | Result                                                          |
| ------------ | --------------------------------------------------------------- |
| Naive        | Fails: 109 successes, source balance -9.0000                    |
| Pessimistic  | 10/10 runs pass                                                 |
| Optimistic   | 10/10 runs pass, 0 conflicts left with 20 attempts              |
| Serializable | 10/10 runs pass, 0 5xx (350 per run before the retry was added) |

### Retry coverage

`src/database/serialization-retry.spec.ts` (5 unit tests, no database):

- retries on `40001` and returns the result of the 3rd attempt
- gives up after 3 attempts with `SerializationRetryExhaustedError`
- uses exponential backoff with jitter (20–40 ms, then 40–80 ms)
- does not retry other database errors (e.g. `23514`)
- does not retry business errors (e.g. 422)

The optimistic retry was checked by setting `MAX_ATTEMPTS = 1`: 326 to 376 conflicts per e2e run, with balances still correct. Conflicts are detected by the database, and the retry is what turns them into successes or 422s.

## Reading the results

- **Pessimistic wins on a single hot account.** Waiting for a row lock is cheaper than replaying a transaction.
- **Optimistic is the slowest here.** Every conflict replays the whole transaction, reads included. It fits low-contention workloads, not 1,000 writers on one row.
- **Serializable is correct without any explicit lock**, but 3 attempts are not enough under this contention: 8.7% of clients got a 409. Those requests failed cleanly (no money moved), but the client has to retry.
- Consistency never depended on the retries. Retries only change availability: how many clients get an answer instead of a 409 or a 500.

## Limits

- k6, the API and PostgreSQL all run on the same MacBook Air with Docker Compose. The pool of 10 connections is the main bottleneck, so latencies mostly measure the wait for a connection.
- Throughput varies a lot between sessions: the pessimistic strategy measured anywhere from 42 to 88 RPS on different days with the same code. Only the same-session comparison above is meaningful.
- k6 sometimes reports `Could not get a VU from the buffer`: the load generator itself is under pressure at 1,000 VUs.

## Correction

Results published earlier for the optimistic strategy (PR `feat/optimistic-locking`) were invalid. `tryOptimisticTransfer` was a copy of the pessimistic path (`SELECT ... FOR UPDATE`, no version check), so those runs measured the pessimistic strategy twice. The numbers above come from the real optimistic implementation.

## Reproduce

```bash
# One strategy
./scripts/run-transfers-load.sh <label> <naive|pessimistic|optimistic|serializable>

# All four, same session
for s in naive pessimistic optimistic serializable; do
  ./scripts/run-transfers-load.sh "$s" "$s"
done

# e2e for the strategy the API is currently running
docker compose exec api npm run test:e2e -- transfers-concurrency

# Retry unit tests
docker compose exec api npm test -- serialization-retry
```

The runner restarts the API with the requested strategy, waits for `/health`, stops if the active strategy in the logs does not match, seeds both accounts to 1,000, runs k6 with `--no-deps`, and prints the final balances.

## Idempotency

`POST /transfers` accepts an `Idempotency-Key` header (optional, 1–255 chars).

| Test                             | Result                                            |
| -------------------------------- | ------------------------------------------------- |
| Same key + same body replayed    | Same response, one debit                          |
| Same key + different body        | 422, no second debit                              |
| 50 concurrent requests, same key | 50 × 201 with identical bodies, exactly one debit |

All 3 tests turn red when idempotency is bypassed.

**Design:** the key is inserted in the same transaction as the transfer (`INSERT ... ON CONFLICT (key) DO NOTHING`). Concurrent requests with the same key wait on the unique index until the first commits, then return the stored response. If the transfer fails (business error or crash), the key rolls back with it, so a retry runs cleanly.

**Limits:** business errors (e.g. insufficient balance) are not stored, so a retry re-runs the check. `jsonb` does not preserve key order: replayed bodies are equal as JSON, not byte for byte. Wired on the pessimistic path only.

import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://api:3000';
const FROM_ID = 'a0000000-0000-4000-8000-000000000001';
const TO_ID = 'a0000000-0000-4000-8000-000000000002';
const AMOUNT = '10';
const MAX_EXPECTED_SUCCESSES = 100;

const succeeded = new Counter('transfers_succeeded');
const rejected = new Counter('transfers_rejected');
const unexpected = new Counter('transfers_unexpected');
const conflicted = new Counter('transfers_conflicted');

export const options = {
  scenarios: {
    burst: {
      executor: 'shared-iterations',
      vus: Number(__ENV.VUS || 1000),
      iterations: 1000,
      maxDuration: '2m',
    },
  },
  thresholds: {
    transfers_succeeded: [`count<=${MAX_EXPECTED_SUCCESSES}`, `count>0`],
    transfers_unexpected: ['count==0'],
  },
};

export default function () {
  const res = http.post(
    `${BASE_URL}/transfers`,
    JSON.stringify({ fromId: FROM_ID, toId: TO_ID, amount: AMOUNT }),
    {
      headers: { 'Content-Type': 'application/json' },
      responseCallback: http.expectedStatuses(201, 409, 422),
    },
  );

  if (res.status === 201) succeeded.add(1);
  else if (res.status === 422) rejected.add(1);
  else if (res.status === 409) conflicted.add(1);
  else unexpected.add(1);

  check(res, {
    'status is 201, 409 or 422': (r) => [201, 409, 422].includes(r.status),
  });
}

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { Account } from '../src/accounts/entities/account.entity.js';
import { IdempotencyKey } from '../src/idempotency/entities/idempotency-key.entity.js';
import { toMinorUnits } from '../src/transfers/money.js';

describe('POST /transfers — idempotency', () => {
  let app: INestApplication;
  let accounts: Repository<Account>;
  let keys: Repository<IdempotencyKey>;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    const dataSource = app.get(DataSource);
    accounts = dataSource.getRepository(Account);
    keys = dataSource.getRepository(IdempotencyKey);
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (body: object, key: string) =>
    request(baseUrl).post('/transfers').set('Idempotency-Key', key).send(body);

  async function setup() {
    const from = await accounts.save(accounts.create({ balance: '100' }));
    const to = await accounts.save(accounts.create({ balance: '0' }));
    return { from, to, key: randomUUID() };
  }

  async function expectSingleDebit(fromId: string, toId: string, amount: string) {
    const from = await accounts.findOneByOrFail({ id: fromId });
    const to = await accounts.findOneByOrFail({ id: toId });
    expect(toMinorUnits(from.balance)).toBe(toMinorUnits('100') - toMinorUnits(amount));
    expect(toMinorUnits(to.balance)).toBe(toMinorUnits(amount));
  }

  it('same key + same body → same response, one transfer', async () => {
    const { from, to, key } = await setup();
    const body = { fromId: from.id, toId: to.id, amount: '10' };

    const first = await post(body, key);
    const replay = await post(body, key);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body).toEqual(first.body);
    await expectSingleDebit(from.id, to.id, '10');
    expect(await keys.countBy({ key })).toBe(1);
  });

  it('same key + different body → 422, no second transfer', async () => {
    const { from, to, key } = await setup();

    const first = await post({ fromId: from.id, toId: to.id, amount: '10' }, key);
    const reused = await post({ fromId: from.id, toId: to.id, amount: '20' }, key);

    expect(first.status).toBe(201);
    expect(reused.status).toBe(422);
    await expectSingleDebit(from.id, to.id, '10');
  });

  it('50 concurrent requests with the same key → exactly one execution', async () => {
    const { from, to, key } = await setup();
    const body = { fromId: from.id, toId: to.id, amount: '10' };

    const responses = await Promise.all(
      Array.from({ length: 50 }, () => post(body, key)),
    );

    const statuses = responses.map((r) => r.status);
    expect(statuses.every((s) => s === 201)).toBe(true);
    for (const r of responses) expect(r.body).toEqual(responses[0].body);
    await expectSingleDebit(from.id, to.id, '10');
    expect(await keys.countBy({ key })).toBe(1);
  });
});
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { Account } from '../src/accounts/entities/account.entity.js';
import { toMinorUnits } from '../src/transfers/money.js';
import { on } from 'events';

const PARALLEL_REQUESTS = 1000;
const RUNS = 10;
const INITIAL_BALANCE =  '100';
const AMOUNT = '1';
const EXPECTED_SUCCESS = 100;

describe('POST /transfers -concurrence', () => {
    let app: INestApplication;
    let accounts: Repository<Account>;
    let baseUrl: string;

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalPipes(
            new ValidationPipe({ whitelist: true, transform: true}),
        );
        await app.listen(0, '127.0.0.1');
        baseUrl = await app.getUrl();
        accounts = app.get(DataSource).getRepository(Account);
    });

    afterAll(async () => {
        await app.close();
    });

    for (let run = 1; run <= RUNS; run ++) {
        it(`run ${run}/${RUNS} : ${PARALLEL_REQUESTS} transferts parallèles`, async () => {
            const from = await accounts.save(
                accounts.create({ balance: INITIAL_BALANCE, }),
            );
            const to = await accounts.save(
                accounts.create({ balance: '0' })
            );
            const reponses = await Promise.all(
                Array.from({ length: PARALLEL_REQUESTS }, () =>
                 request(baseUrl)
                    .post('/transfers')
                    .send({ fromId: from.id, toId: to.id, amount: AMOUNT})
                ),
            );

            const successes = reponses.filter((r) => r.status === 201).length;
            const rejected = reponses.filter((r) => r.status === 422).length;
            const fromAfter = await accounts.findOneByOrFail({ id: from.id });
            const toAfter = await accounts.findOneByOrFail({ id: to.id });

            const conflicts = reponses.filter((r) => r.status === 409).length;
            const errors = reponses.filter((r) => r.status === 500).length;
            console.log(
                `run ${run}: ${successes} succès, ${conflicts} conflits 409, ${errors} erreurs 5xx, solde source = ${fromAfter.balance}`,
            );

            const debited = toMinorUnits(INITIAL_BALANCE) - toMinorUnits(fromAfter.balance);

            expect(toMinorUnits(fromAfter.balance)).toBeGreaterThanOrEqual(0n);
            expect(successes).toBeLessThanOrEqual(EXPECTED_SUCCESS);
            expect(errors).toBe(0);
            expect(successes + rejected + conflicts).toBe(PARALLEL_REQUESTS);
            expect(debited).toBe(BigInt(successes) * toMinorUnits(AMOUNT));
            expect(toMinorUnits(toAfter.balance)).toBe(debited);
        }, 60_000);
    }
});
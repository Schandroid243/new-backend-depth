import 'reflect-metadata';
import 'dotenv/config';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSource } from 'typeorm';
import { Account } from  '../accounts/entities/account.entity.js';
import { Transfer } from '../transfers/entities/transfer.entity.js';
import { IdempotencyKey } from '../idempotency/entities/idempotency-key.entity.js';

const currenDir = dirname(fileURLToPath(import.meta.url));

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  username: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,

  entities: [Account, Transfer, IdempotencyKey],
  migrations: [join(currenDir, '..', 'migrations', '*.js')],

  synchronize: false,
  logging: true,
});
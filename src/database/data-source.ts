import 'reflect-metadata';
import 'dotenv/config';

import { DataSource } from 'typeorm';
import { Account } from  '../accounts/entities/account.entity.js';
import { Transfer } from '../transfers/entities/transfer.entity.js';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT),
  username: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,

  entities: [Account, Transfer],
  migrations: ['src/migrations/*.ts'],

  synchronize: false,
  logging: true,
});
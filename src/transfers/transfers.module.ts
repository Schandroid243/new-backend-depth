import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transfer } from './entities/transfer.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { IdempotencyKey } from '../idempotency/entities/idempotency-key.entity.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';
import { IdempotencyService } from '../idempotency/idempotency.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transfer, Account, IdempotencyKey]),
  ],
  controllers: [TransfersController],
  providers: [TransfersService, IdempotencyService]
})
export class TransfersModule {}

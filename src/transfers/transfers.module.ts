import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transfer } from './entities/transfer.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transfer, Account]),
  ],
  controllers: [TransfersController],
  providers: [TransfersService]
})
export class TransfersModule {}

import { Injectable, 
    NotFoundException,
    BadRequestException,
    UnprocessableEntityException, 
    ConflictException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { Account } from '../accounts/entities/account.entity.js';
import { toMinorUnits } from './money.js';
import { SerializationRetryExhaustedError, withSerializationRetry } from '../database/serialization-retry.js';

type LockingStrategy = 'pessimistic' | 'optimistic' | 'serializable';
const MAX_ATTEMPS = 20;

class OptimisticLockConflickError extends Error {}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class TransfersService {
    private readonly logger = new Logger(TransfersService.name);
    private readonly locking: LockingStrategy = (
      ['optimistic', 'serializable'] as const 
    ).includes(process.env.TRANSFER_LOCKING as never)
    ? (process.env.TRANSFER_LOCKING as LockingStrategy)
    : 'pessimistic';
    constructor(private readonly dataSource: DataSource) {
      this.logger.log(
        `Strategie de verrouillage : ${this.locking} (TRANSFER_LOCKING=${process.env.TRANSFER_LOCKING ?? 'non defini'})`,
      )
    }

    async transfer(dto: CreateTransferDto) {
        this.assertTransferIsValid(dto);
        switch (this.locking) {
          case 'optimistic':
            return this.transferOptimistic(dto);
          case 'serializable':
            return this.transferSerializable(dto);
          default:
            return this.transferPessimistic(dto);
        }
    }

    private assertTransferIsValid(dto: CreateTransferDto): void {
      if (dto.fromId === dto.toId) {
        throw new BadRequestException(
            'Le compte source et le compte de destination doivent être différents.'
        );
      }

      if (/^0(?:\.0{1,4})?$/ .test(dto.amount)) {
        throw new BadRequestException(
            'Le montant du transfert doit être positif.'
        );
      }
    }

    private async transferSerializable(dto: CreateTransferDto) {
      try {
        return await withSerializationRetry(() => this.serializableAttempt(dto), {
          maxAttempts: 3,
        });
      } catch (error) {
        if (error instanceof SerializationRetryExhaustedError) {
          throw new ConflictException('Conflit de sérialisation persistant, réessayez.');
        }
        throw error;
      }
    }

    private async serializableAttempt(dto: CreateTransferDto) {
      return this.dataSource.transaction('SERIALIZABLE', async (manager) => {
        const accounts = manager.getRepository(Account);

        const from = await accounts.findOneBy({ id: dto.fromId });
        if (!from) {
          throw new NotFoundException(`Compte source ${dto.fromId} introuvable.`);
        }
        const to = await accounts.findOneBy({ id: dto.toId });
        if (!to) {
          throw new NotFoundException(`Compte destination ${dto.toId} introuvable.`);
        }
        if (toMinorUnits(from.balance) < toMinorUnits(dto.amount)) {
          throw new UnprocessableEntityException('Sold insuffisant.');
        }

        await accounts
          .createQueryBuilder()
          .update(Account)
          .set({ balance: () => 'balance - :amount' })
          .where('id = :id', { id: from.id })
          .setParameter('amount', dto.amount)
          .execute();
        
        await accounts
          .createQueryBuilder()
          .update(Account)
          .set({ balance: () => 'balance + :amount' })
          .where('id = :id', { id: to.id })
          .setParameter('amount', dto.amount)
          .execute();
        
        return { fromId: from.id, ToId: to.id, amount: dto.amount };
      })
    }

    private async transferOptimistic(dto: CreateTransferDto) {
      for (let attempt = 1; attempt <= MAX_ATTEMPS; attempt++) {
        try {
          return await this.tryOptimisticTransfer(dto);
        } catch (error) {
          if (!(error instanceof OptimisticLockConflickError)) throw error;
          await sleep(Math.random() * 10 * attempt);
        }
      }
      throw new ConflictException('Trop de conflits concurrents, réessayez');
    }

    private tryOptimisticTransfer(dto: CreateTransferDto) {
      return this.dataSource.transaction(async (manager) => {
          const accounts = manager.getRepository(Account);
          const lockAccount = (id: string) =>
            accounts.findOne({
              where: { id },
              lock: { mode: 'pessimistic_write' },
            });
          //Always lock in the same order to avoid deadlocks
          const [firstId, secondId] = [dto.fromId, dto.toId].sort();
          const locked = new Map<string, Account | null>();
          locked.set(firstId, await lockAccount(firstId));
          locked.set(secondId, await lockAccount(secondId));

          const from = locked.get(dto.fromId);
          if(!from) {
            throw new NotFoundException(`Compte source ${dto.fromId} inrouvable.`);
          }
          const to = locked.get(dto.toId);
          if(!to) {
            throw new NotFoundException(`Compte destination ${dto.toId} introuvable.`);
          }
          if (toMinorUnits(from.balance) < toMinorUnits(dto.amount)) {
            throw new UnprocessableEntityException('Solde insuffisant.');
          }
          await accounts
                .createQueryBuilder()
                .update(Account)
                .set({ balance: () => 'balance - :amount' })
                .where('id = :id', { id: from.id })
                .setParameter('amount', dto.amount)
                .execute();
          await accounts
                .createQueryBuilder()
                .update(Account)
                .set({ balance: () => 'balance + :amount' })
                .where('id = :id', { id: to.id })
                .setParameter('amount', dto.amount)
                .execute();
          return { fromId: from.id, toId: to.id, amount: dto.amount };
        
        })
    }

    private async transferPessimistic(dto: CreateTransferDto) {
      return this.dataSource.transaction(async (manager) => {
          const accounts = manager.getRepository(Account);
          const lockAccount = (id: string) =>
            accounts.findOne({
              where: { id },
              lock: { mode: 'pessimistic_write' },
            });
          //Always lock in the same order to avoid deadlocks
          const [firstId, secondId] = [dto.fromId, dto.toId].sort();
          const locked = new Map<string, Account | null>();
          locked.set(firstId, await lockAccount(firstId));
          locked.set(secondId, await lockAccount(secondId));

          const from = locked.get(dto.fromId);
          if(!from) {
            throw new NotFoundException(`Compte source ${dto.fromId} inrouvable.`);
          }
          const to = locked.get(dto.toId);
          if(!to) {
            throw new NotFoundException(`Compte destination ${dto.toId} introuvable.`);
          }
          if (toMinorUnits(from.balance) < toMinorUnits(dto.amount)) {
            throw new UnprocessableEntityException('Solde insuffisant.');
          }
          await accounts
                .createQueryBuilder()
                .update(Account)
                .set({ balance: () => 'balance - :amount' })
                .where('id = :id', { id: from.id })
                .setParameter('amount', dto.amount)
                .execute();
          await accounts
                .createQueryBuilder()
                .update(Account)
                .set({ balance: () => 'balance + :amount' })
                .where('id = :id', { id: to.id })
                .setParameter('amount', dto.amount)
                .execute();
          return { fromId: from.id, toId: to.id, amount: dto.amount };
        
        })
    }
}

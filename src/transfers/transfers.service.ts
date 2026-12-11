import { Injectable, 
    NotFoundException,
    BadRequestException,
    UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { Account } from '../accounts/entities/account.entity.js';
import { toMinorUnits } from './money.js';

@Injectable()
export class TransfersService {
    constructor(private readonly dataSource: DataSource) {}

    async transfer(dto: CreateTransferDto) {
        this.assertTransferIsValid(dto);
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
}

import {
    ConflictException,
    Injectable,
    UnprocessableEntityException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { IdempotencyKey } from './entities/idempotency-key.entity.js';

export function hashRequest(payload: Record<string, unknown>): string {
    const canonical = JSON.stringify(payload, Object.keys(payload).sort());
    return createHash('sha256').update(canonical).digest('hex');
}

@Injectable()
export class IdempotencyService {
    async run<T>(
        manager: EntityManager,
        key: string,
        requestHash: string,
        operation: () => Promise<T>,
    ): Promise<T> {
        const inserted: unknown[] = await manager.query(
            `INSERT INTO idempotency_keys (key, request_hash, status)
             VALUES ($1, $2, 'processing')
             ON CONFLICT (key) DO NOTHING
             RETURNING key`,
             [key, requestHash],
        );

        if (inserted.length === 0) {
            const existing = await manager.findOneByOrFail(IdempotencyKey, { key });
            if (existing.requestHash !== requestHash) {
                throw new UnprocessableEntityException(
                    'Idempotency-key already used with a different request',
                );
            }

            if (existing.status !== 'completed') {
                throw new ConflictException('Request still in progress, retry later');
            }
            return existing.responseBody as T;
        }

        const body = await operation();
        await manager.update(
            IdempotencyKey,
            { key },
            { status: 'completed', responseStatus: 201, responseBody: body as object },
        );
        return body;
    }
}
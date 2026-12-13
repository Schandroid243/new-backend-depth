import { UnprocessableEntityException } from "@nestjs/common";
import { QueryFailedError } from 'typeorm';
import {
    SerializationRetryExhaustedError,
    withSerializationRetry,
} from './serialization-retry.js';

const pgError = (code: string) => new QueryFailedError(
    'UPDATE accounts ...',
    [],
    Object.assign(new Error(`pg error ${code}`), { code }),
);

describe('withSerializationRetry', () => {
    it('retries on 40001 and returns the result of the 3rd attempt', async () => {
        const operation = vi
            .fn()
            .mockRejectedValueOnce(pgError('40001'))
            .mockRejectedValueOnce(pgError('40001'))
            .mockResolvedValue('ok')
        
        const sleep = vi.fn().mockResolvedValue(undefined);
        
        await expect(withSerializationRetry(operation, { sleep })).resolves.toBe('ok');
        expect(operation).toHaveBeenCalledTimes(3);
        expect(sleep).toHaveBeenCalledTimes(2);
    });

    it('gives us after 3 attempts', async () => {
        const operation = vi.fn().mockRejectedValue(pgError('40001'));
        const sleep = vi.fn().mockResolvedValue(undefined);

        await expect(withSerializationRetry(operation, { sleep })).rejects.toBeInstanceOf(
            SerializationRetryExhaustedError
        );
        expect(operation).toHaveBeenCalledTimes(3);
        expect(sleep).toHaveBeenCalledTimes(2);
    });

    it('uses exponential backoff with jitter', async () => {
        const operation = vi.fn().mockRejectedValue(pgError('40001'));
        const sleep = vi.fn().mockResolvedValue(undefined);

        await expect(
            withSerializationRetry(operation, { sleep, baseDelayMs: 20 }),
        ).rejects.toBeInstanceOf(SerializationRetryExhaustedError);
        expect(sleep).toHaveBeenCalledTimes(2);

        const [first, second] = sleep.mock.calls.map(([ms]) => ms as number);
        expect(first).toBeGreaterThanOrEqual(20);
        expect(first).toBeLessThan(40);
        expect(second).toBeGreaterThanOrEqual(40);
        expect(second).toBeLessThan(80);
    });

    it('does not retry other database errors', async () => {
        const checkViolation = pgError('23514');
        const operation = vi.fn().mockRejectedValue(checkViolation);
        const sleep = vi.fn();

        await expect(withSerializationRetry(operation, { sleep })).rejects.toBe(checkViolation);
        expect(operation).toHaveBeenCalledTimes(1);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('does not retry business errors', async () => {
        const operation = vi
            .fn()
            .mockRejectedValue(new UnprocessableEntityException('Solde insuffisant.'));
        
        await expect(withSerializationRetry(operation)).rejects.toBeInstanceOf(
            UnprocessableEntityException,
        );
        expect(operation).toHaveBeenCalledTimes(1);
    });
});
import { QueryFailedError } from 'typeorm';

export const SERIALIZABLE_FAILURE = '40001';

export interface RetryOptions {
    maxAttempts?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
}

export class SerializationRetryExhaustedError extends Error {
    constructor(
        readonly attempts: number,
        options?: {cause?: unknown}
    ) {
        super(`Serialization failure after ${attempts} attemps`, options);
    }
}

export function isSerializationFailure(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const code = (error.driverError as { code?: string } | undefined)?.code;
    return code === SERIALIZABLE_FAILURE;
}

const defaultSleep = (ms: number) => 
    new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function withSerializationRetry<T>(
    operation: () => Promise<T>,
    { maxAttempts = 3, baseDelayMs = 20, sleep = defaultSleep }: RetryOptions = {},
): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await operation();
        } catch (error) {
            if (!isSerializationFailure(error)) {
                throw error;
            }
            if (attempt >= maxAttempts) {
                throw new SerializationRetryExhaustedError(attempt, { cause: error});
            }
            const backoff = baseDelayMs * 2 ** (attempt - 1);
            await sleep(backoff + Math.random() * backoff);
        }
    }
}

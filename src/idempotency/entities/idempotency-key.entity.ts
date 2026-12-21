import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('idempotency_keys')
export class IdempotencyKey {
    @PrimaryColumn({ type: 'varchar', length: 255 })
    key!: string;

    @Column({ name: 'request_hash', type: 'char', length: 64 })
    requestHash!: string;

    @Column({ type: 'varchar', length: 20})
    status!: 'processing' | 'completed';

    @Column({ name: 'response_status', type: 'int', nullable: true})
    responseStatus!: number | null;

    @Column({ name:'response_body', type:'jsonb', nullable: true })
    responseBody!: unknown;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;
}
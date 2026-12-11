import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn
} from 'typeorm';   

@Entity({ name: 'transfers' })
export class Transfer {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ name: 'from_id', type:'uuid'})
    fromId!: string;

    @Column({ name: 'to_id', type: 'uuid'})
    toId!: string;

    @Column({
        type: 'numeric',
        precision: 19,
        scale: 4
    })
    amount!: string;

    @CreateDateColumn({
        name: 'created_at',
        type: 'timestamptz'
    })
    createdAt!: Date;
}
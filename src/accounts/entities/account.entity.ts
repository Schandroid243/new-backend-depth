import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

@Entity({name: 'accounts'})
export class Account {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({
        type: 'numeric',
        precision: 19,
        scale: 4,
        default: 0,
    })
    balance!: string;

    @Column({
        type: 'int',
        default: 1
    })
    version!: number;
}
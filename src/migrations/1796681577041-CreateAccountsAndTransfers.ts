import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAccountsAndTransfers1796681577041 implements MigrationInterface {
    name = 'CreateAccountsAndTransfers1796681577041'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "balance" numeric(19,4) NOT NULL DEFAULT '0', CONSTRAINT "PK_5a7a02c20412299d198e097a8fe" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "transfers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "from_id" uuid NOT NULL, "to_id" uuid NOT NULL, "amount" numeric(19,4) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f712e908b465e0085b4408cabc3" PRIMARY KEY ("id"), CONSTRAINT "FK_transfers_from_account" FOREIGN KEY ("from_id") REFERENCES "accounts"("id"), CONSTRAINT "FK_transfers_to_account" FOREIGN KEY ("to_id") REFERENCES "accounts"("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "transfers"`);
        await queryRunner.query(`DROP TABLE "accounts"`);
    }

}

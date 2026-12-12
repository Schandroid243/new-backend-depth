import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAccountVersion1797007925039 implements MigrationInterface {
    name = 'AddAccountVersion1797007925039'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transfers" DROP CONSTRAINT "FK_transfers_from_account"`);
        await queryRunner.query(`ALTER TABLE "transfers" DROP CONSTRAINT "FK_transfers_to_account"`);
        await queryRunner.query(`ALTER TABLE "accounts" ADD "version" integer NOT NULL DEFAULT '1'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "version"`);
        await queryRunner.query(`ALTER TABLE "transfers" ADD CONSTRAINT "FK_transfers_to_account" FOREIGN KEY ("to_id") REFERENCES "accounts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transfers" ADD CONSTRAINT "FK_transfers_from_account" FOREIGN KEY ("from_id") REFERENCES "accounts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

}

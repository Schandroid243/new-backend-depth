import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIdempotencyKeys1797857830675 implements MigrationInterface {
    name = 'AddIdempotencyKeys1797857830675'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "idempotency_keys" ("key" character varying(255) NOT NULL, "request_hash" character(64) NOT NULL, "status" character varying(20) NOT NULL, "response_status" integer, "response_body" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_0afd83cbf08c9d12089a9bffc5e" PRIMARY KEY ("key"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "idempotency_keys"`);
    }

}

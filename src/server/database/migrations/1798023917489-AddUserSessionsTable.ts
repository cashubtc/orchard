import type {MigrationInterface, QueryRunner} from 'typeorm';

export class AddUserSessionsTable1798023917489 implements MigrationInterface {
	name = 'AddUserSessionsTable1798023917489';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`
			CREATE TABLE "user_sessions" (
				"id" varchar PRIMARY KEY NOT NULL,
				"user_id" varchar NOT NULL,
				"started_at" integer NOT NULL,
				"expires_at" integer NOT NULL,
				"ended_at" integer,
				"end_reason" text,
				CONSTRAINT "CHK_user_sessions_expiry" CHECK (typeof("expires_at") = 'integer'),
				CONSTRAINT "CHK_user_sessions_end" CHECK (typeof("started_at") = 'integer' AND (("ended_at" IS NULL AND "end_reason" IS NULL) OR (typeof("ended_at") = 'integer' AND "end_reason" IS NOT NULL AND "ended_at" >= "started_at"))),
				CONSTRAINT "FK_e9658e959c490b0a634dfc54783" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
			)
		`);
		await queryRunner.query(`CREATE INDEX "IDX_user_sessions_user_id" ON "user_sessions" ("user_id")`);
		await queryRunner.query(`CREATE INDEX "IDX_user_sessions_expires_at" ON "user_sessions" ("expires_at") WHERE "ended_at" IS NULL`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`DROP INDEX "IDX_user_sessions_expires_at"`);
		await queryRunner.query(`DROP INDEX "IDX_user_sessions_user_id"`);
		await queryRunner.query(`DROP TABLE "user_sessions"`);
	}
}

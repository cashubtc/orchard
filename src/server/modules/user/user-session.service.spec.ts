/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import {TypeOrmModule} from '@nestjs/typeorm';
import {DataSource} from 'typeorm';
/* Application Dependencies */
import {migratedDatabase} from '#server/test/database';
/* Local Dependencies */
import {UserSessionService} from './user-session.service.js';
import {UserSession} from './user-session.entity.js';
import {User} from './user.entity.js';
import {UserRole, UserSessionEndReason} from './user.enums.js';
import type {VerifiedUser} from './user.types.js';

describe('UserSessionService', () => {
	let module: TestingModule;
	let userSessionService: UserSessionService;
	let data_source: DataSource;
	const expires_at = Math.floor(Date.now() / 1000) + 3600;

	/** Insert a user the way the users table stores one */
	const insertUser = async (id: string): Promise<void> => {
		await data_source.query(
			`INSERT INTO "users" ("id", "name", "password_hash", "role", "active", "created_at") VALUES (?, ?, 'hash', ?, 1, 100)`,
			[id, `user-${id}`, UserRole.READER],
		);
	};

	/** Insert a session with SQL, as a writer that skips the service would */
	const insertSession = (
		id: string,
		user_id: string,
		ended_at: number | string | null,
		end_reason: string | null,
		expiry: number | string = expires_at,
	): Promise<unknown> =>
		data_source.query(
			`INSERT INTO "user_sessions" ("id", "user_id", "started_at", "ended_at", "end_reason", "expires_at") VALUES (?, ?, 100, ?, ?, ?)`,
			[id, user_id, ended_at, end_reason, expiry],
		);

	/** Insert a live session that starts an hour from now, as one started before the clock stepped back would */
	const insertSessionStartingAhead = async (id: string, user_id: string): Promise<number> => {
		const started_at = Math.floor(Date.now() / 1000) + 3600;
		await data_source.query(`INSERT INTO "user_sessions" ("id", "user_id", "started_at", "expires_at") VALUES (?, ?, ?, ?)`, [
			id,
			user_id,
			started_at,
			started_at + 3600,
		]);
		return started_at;
	};

	/** A user whose password was checked against the hash insertUser stores */
	const verified = (id: string): VerifiedUser => ({id, password_hash: 'hash'});

	/** Every session of a user, oldest first */
	const sessionsOf = (user_id: string): Promise<UserSession[]> =>
		data_source.getRepository(UserSession).find({where: {user_id}, order: {started_at: 'ASC', ended_at: 'ASC'}});

	beforeEach(async () => {
		module = await Test.createTestingModule({
			imports: [migratedDatabase([User, UserSession]), TypeOrmModule.forFeature([UserSession])],
			providers: [UserSessionService],
		}).compile();
		userSessionService = module.get(UserSessionService);
		data_source = module.get(DataSource);
		await insertUser('alice');
		await insertUser('bob');
	});

	afterEach(async () => {
		await module.close();
	});

	describe('store', () => {
		it('accepts several live sessions for the same user, next to ended ones', async () => {
			await insertSession('s1', 'alice', 200, UserSessionEndReason.SIGNED_OUT);
			await insertSession('s2', 'alice', null, null);

			await expect(insertSession('s3', 'alice', null, null)).resolves.toBeDefined();
		});

		it('rejects an end time without a reason, and a reason without an end time', async () => {
			await expect(insertSession('s1', 'alice', 200, null)).rejects.toThrow(/CHECK constraint failed/);
			await expect(insertSession('s2', 'alice', null, UserSessionEndReason.SIGNED_OUT)).rejects.toThrow(/CHECK constraint failed/);
		});

		it('rejects a session that ends before it starts', async () => {
			await expect(insertSession('s1', 'alice', 99, UserSessionEndReason.SIGNED_OUT)).rejects.toThrow(/CHECK constraint failed/);
		});

		it('rejects non-integer timestamps', async () => {
			await expect(insertSession('s4', 'alice', null, null, 'later')).rejects.toThrow(/CHECK constraint failed/);
			await expect(
				data_source.query(
					`INSERT INTO "user_sessions" ("id", "user_id", "started_at", "expires_at") VALUES ('s1', 'alice', 'soon', 200)`,
				),
			).rejects.toThrow(/CHECK constraint failed/);
			await expect(insertSession('s2', 'alice', 'later', UserSessionEndReason.SIGNED_OUT)).rejects.toThrow(/CHECK constraint failed/);
			await expect(insertSession('s3', 'alice', 200.5, UserSessionEndReason.SIGNED_OUT)).rejects.toThrow(/CHECK constraint failed/);
		});

		it('rejects a session of a user that does not exist', async () => {
			await expect(insertSession('s1', 'nobody', null, null)).rejects.toThrow(/FOREIGN KEY constraint failed/);
		});

		it("deletes a user's live and ended sessions with the user, and leaves other users' sessions", async () => {
			await insertSession('s1', 'alice', 200, UserSessionEndReason.SIGNED_OUT);
			await insertSession('s2', 'alice', null, null);
			await insertSession('s3', 'bob', null, null);

			await data_source.query(`DELETE FROM "users" WHERE "id" = 'alice'`);

			expect(await sessionsOf('alice')).toEqual([]);
			expect(await sessionsOf('bob')).toEqual([expect.objectContaining({id: 's3'})]);
		});
	});

	describe('startSession', () => {
		it('starts a live session', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);

			expect(await sessionsOf('alice')).toEqual([
				expect.objectContaining({id: session.id, user_id: 'alice', expires_at, ended_at: null, end_reason: null}),
			]);
		});

		it("keeps the user's other live sessions live", async () => {
			const first = await userSessionService.startSession(verified('alice'), expires_at);
			const second = await userSessionService.startSession(verified('alice'), expires_at);

			const sessions = await sessionsOf('alice');
			expect(sessions.map((session) => session.id).sort()).toEqual([first.id, second.id].sort());
			expect(sessions.every((session) => session.ended_at === null && session.end_reason === null)).toBe(true);
		});

		it('starts concurrent sign-ins of the same user', async () => {
			const started = await Promise.all([
				userSessionService.startSession(verified('alice'), expires_at),
				userSessionService.startSession(verified('alice'), expires_at),
				userSessionService.startSession(verified('bob'), expires_at),
			]);

			expect(new Set(started.map((session) => session.id)).size).toBe(3);
			expect(await sessionsOf('alice')).toHaveLength(2);
		});

		it('starts a session alongside a transaction that is still open', async () => {
			let session: Pick<UserSession, 'id'>;
			await data_source.transaction(async () => {
				session = await userSessionService.startSession(verified('alice'), expires_at);
			});

			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({id: session.id, ended_at: null})]);
		});

		it('rejects when the checked hash is no longer the stored one, and keeps the live session', async () => {
			const live = await userSessionService.startSession(verified('alice'), expires_at);
			await data_source.query(`UPDATE "users" SET "password_hash" = 'changed' WHERE "id" = 'alice'`);

			await expect(userSessionService.startSession(verified('alice'), expires_at)).rejects.toThrow(/Sign in again/);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({id: live.id, ended_at: null})]);
		});

		it('keeps the live session when rejected on a given manager', async () => {
			const live = await userSessionService.startSession(verified('alice'), expires_at);
			await data_source.query(`UPDATE "users" SET "password_hash" = 'changed' WHERE "id" = 'alice'`);

			await expect(userSessionService.startSession(verified('alice'), expires_at, data_source.manager)).rejects.toThrow(
				/Sign in again/,
			);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({id: live.id, ended_at: null})]);
		});

		it('rejects a deactivated user', async () => {
			await data_source.query(`UPDATE "users" SET "active" = 0 WHERE "id" = 'bob'`);

			await expect(userSessionService.startSession(verified('bob'), expires_at)).rejects.toThrow(/Sign in again/);
			expect(await sessionsOf('bob')).toEqual([]);
		});
	});

	describe('session expiry', () => {
		const now = 1000;

		beforeEach(() => {
			jest.spyOn(Date, 'now').mockReturnValue(now * 1000);
		});

		afterEach(() => {
			jest.restoreAllMocks();
		});

		it('extends only a live session of the same user and keeps it through cleanup', async () => {
			await insertSession('live', 'alice', null, null, now + 1);
			await expect(userSessionService.refreshSession('live', 'bob', now + 10)).resolves.toBe(false);
			await expect(userSessionService.refreshSession('live', 'alice', now + 10)).resolves.toBe(true);
			jest.spyOn(Date, 'now').mockReturnValue((now + 1) * 1000);
			await expect(userSessionService.cleanupExpiredSessions()).resolves.toBe(0);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({expires_at: now + 10})]);
		});

		it('stops accepting, refreshing and ending a session at its expiry', async () => {
			await insertSession('expired', 'alice', null, null, now);
			await expect(userSessionService.getLiveSessionUser('expired', 'alice')).resolves.toBeNull();
			await expect(userSessionService.refreshSession('expired', 'alice', now + 10)).resolves.toBe(false);
			await expect(userSessionService.signOut('expired', 'alice')).resolves.toBe(false);
			await expect(userSessionService.endLiveSessions('alice', UserSessionEndReason.DEACTIVATED)).resolves.toBe(0);
		});

		it('deletes only lapsed rows and cannot refresh ended or deleted sessions', async () => {
			await insertSession('past', 'alice', null, null, now - 1);
			await insertSession('due', 'alice', null, null, now);
			await insertSession('ended', 'alice', 200, UserSessionEndReason.SIGNED_OUT, now - 1);
			await insertSession('live', 'alice', null, null, now + 1);
			await insertSession('out', 'bob', 200, UserSessionEndReason.SIGNED_OUT, now + 1);

			await expect(userSessionService.cleanupExpiredSessions()).resolves.toBe(2);
			expect((await sessionsOf('alice')).map(({id}) => id)).toEqual(['live', 'ended']);
			await expect(userSessionService.refreshSession('due', 'alice', now + 10)).resolves.toBe(false);
			await expect(userSessionService.refreshSession('out', 'bob', now + 10)).resolves.toBe(false);
		});
	});

	describe('endLiveSessions', () => {
		it("ends every live session of the user with the reason, and leaves other users' sessions live", async () => {
			const first = await userSessionService.startSession(verified('alice'), expires_at);
			const second = await userSessionService.startSession(verified('alice'), expires_at);
			const bob_session = await userSessionService.startSession(verified('bob'), expires_at);

			await expect(userSessionService.endLiveSessions('alice', UserSessionEndReason.DEACTIVATED)).resolves.toBe(2);

			const sessions = await sessionsOf('alice');
			expect(sessions.map((session) => session.id).sort()).toEqual([first.id, second.id].sort());
			expect(sessions.every((session) => session.end_reason === UserSessionEndReason.DEACTIVATED)).toBe(true);
			expect(await sessionsOf('bob')).toEqual([expect.objectContaining({id: bob_session.id, ended_at: null})]);
		});

		it('keeps the end reason of a session that had already ended', async () => {
			const signed_out = await userSessionService.startSession(verified('alice'), expires_at);
			await userSessionService.signOut(signed_out.id, 'alice');
			await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.endLiveSessions('alice', UserSessionEndReason.PASSWORD_CHANGED)).resolves.toBe(1);
			const sessions = await sessionsOf('alice');
			expect(sessions.find((session) => session.id === signed_out.id).end_reason).toBe(UserSessionEndReason.SIGNED_OUT);
		});

		it('rejects a missing user id instead of ending every live session', async () => {
			await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.endLiveSessions(undefined, UserSessionEndReason.DEACTIVATED)).rejects.toThrow(/user_id/);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({ended_at: null})]);
		});

		it('ends a session that started after the current time, at its start', async () => {
			const started_at = await insertSessionStartingAhead('ahead', 'alice');

			await userSessionService.endLiveSessions('alice', UserSessionEndReason.DEACTIVATED);

			expect(await sessionsOf('alice')).toEqual([
				expect.objectContaining({id: 'ahead', ended_at: started_at, end_reason: UserSessionEndReason.DEACTIVATED}),
			]);
		});
	});

	describe('signOut', () => {
		it("ends that session only, and leaves the user's other sessions live", async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);
			const other = await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.signOut(session.id, 'alice')).resolves.toBe(true);
			const sessions = await sessionsOf('alice');
			expect(sessions.find((row) => row.id === session.id).end_reason).toBe(UserSessionEndReason.SIGNED_OUT);
			expect(sessions.find((row) => row.id === other.id)).toEqual(expect.objectContaining({ended_at: null, end_reason: null}));
		});

		it('returns false for an ended session and keeps its first end reason', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);
			await userSessionService.endLiveSessions('alice', UserSessionEndReason.DEACTIVATED);

			await expect(userSessionService.signOut(session.id, 'alice')).resolves.toBe(false);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({end_reason: UserSessionEndReason.DEACTIVATED})]);
		});

		it('returns false for a session of another user', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.signOut(session.id, 'bob')).resolves.toBe(false);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({ended_at: null})]);
		});

		it('ends a session that started after the current time', async () => {
			await insertSessionStartingAhead('ahead', 'alice');

			await expect(userSessionService.signOut('ahead', 'alice')).resolves.toBe(true);
			expect(await sessionsOf('alice')).toEqual([expect.objectContaining({end_reason: UserSessionEndReason.SIGNED_OUT})]);
		});
	});

	describe('getLiveSessionUser', () => {
		it('returns the stored user of a live session', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.getLiveSessionUser(session.id, 'alice')).resolves.toEqual(
				expect.objectContaining({id: 'alice', name: 'user-alice'}),
			);
		});

		it('returns null once the session has ended', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);
			await userSessionService.signOut(session.id, 'alice');

			await expect(userSessionService.getLiveSessionUser(session.id, 'alice')).resolves.toBeNull();
		});

		it('returns null for a session of another user', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.getLiveSessionUser(session.id, 'bob')).resolves.toBeNull();
		});

		it('returns null for a live session of an inactive user', async () => {
			const session = await userSessionService.startSession(verified('alice'), expires_at);
			await data_source.query(`UPDATE "users" SET "active" = 0 WHERE "id" = 'alice'`);

			await expect(userSessionService.getLiveSessionUser(session.id, 'alice')).resolves.toBeNull();
		});

		it('rejects a missing session id instead of matching any live session of the user', async () => {
			await userSessionService.startSession(verified('alice'), expires_at);

			await expect(userSessionService.getLiveSessionUser(undefined, 'alice')).rejects.toThrow(/session_id/);
		});
	});
});

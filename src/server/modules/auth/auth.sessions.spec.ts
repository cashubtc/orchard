/* Core Dependencies */
import {UnauthorizedException} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {ExecutionContextHost} from '@nestjs/core/helpers/execution-context-host.js';
import {JwtModule, JwtService} from '@nestjs/jwt';
import {Test, type TestingModule} from '@nestjs/testing';
/* Vendor Dependencies */
import {expect} from '@jest/globals';
import {TypeOrmModule} from '@nestjs/typeorm';
import {DataSource} from 'typeorm';
/* Application Dependencies */
import {AuthAuthenticationService} from '#server/modules/api/auth/authentication/authentication.service';
import {AuthInitializationService} from '#server/modules/api/auth/initialization/initialization.service';
import {AuthSignupService} from '#server/modules/api/auth/signup/authsignup.service';
import {ErrorService} from '#server/modules/error/error.service';
import {Invite} from '#server/modules/invite/invite.entity';
import {InviteService} from '#server/modules/invite/invite.service';
import {UserSessionEndReason} from '#server/modules/user/user.enums';
import {User} from '#server/modules/user/user.entity';
import {UserSessionService} from '#server/modules/user/user-session.service';
import {UserSession} from '#server/modules/user/user-session.entity';
import {UserModule} from '#server/modules/user/user.module';
import {UserService} from '#server/modules/user/user.service';
import {migratedDatabase} from '#server/test/database';
/* Local Dependencies */
import {AuthService} from './auth.service.js';
import type {JwtPayload, OrchardAuthToken} from './auth.types.js';
import {GqlAuthenticationGuard} from './guards/authentication.guard.js';
import {AuthStrategy} from './strategy/auth.strategy.js';
import {TokenBlacklist} from './token-blacklist.entity.js';

describe('Authentication against the migrated database', () => {
	let module: TestingModule;
	let db: DataSource;
	let auth: AuthService;
	let jwt: JwtService;
	let users: UserService;
	let first: OrchardAuthToken;
	let user_id: string;
	const credentials = {name: 'admin', password: 'password'};

	beforeEach(async () => {
		jest.spyOn(Date, 'now').mockReturnValue(Date.now());
		module = await Test.createTestingModule({
			imports: [
				migratedDatabase([User, UserSession, TokenBlacklist, Invite]),
				TypeOrmModule.forFeature([TokenBlacklist, Invite]),
				UserModule,
				JwtModule.register({secret: 'test-secret'}),
			],
			providers: [
				{provide: ConfigService, useValue: new ConfigService({server: {jwt_secret: 'test-secret', setup_key: 'setup'}})},
				AuthService,
				AuthStrategy,
				GqlAuthenticationGuard,
				AuthInitializationService,
				AuthSignupService,
				AuthAuthenticationService,
				ErrorService,
				InviteService,
			],
		}).compile();
		db = module.get(DataSource);
		auth = module.get(AuthService);
		jwt = module.get(JwtService);
		users = module.get(UserService);
		first = await module.get(AuthInitializationService).initialize('initialize', {...credentials, key: 'setup'});
		user_id = jwt.verify<JwtPayload>(first.access_token).sub;
	});

	afterEach(async () => {
		jest.restoreAllMocks();
		await module.close();
	});

	/** Authenticate through the HTTP strategy or the subscription connection parameters. */
	const access = (token: string, operation: 'query' | 'subscription'): Promise<boolean> => {
		const req =
			operation === 'query'
				? {headers: {authorization: `Bearer ${token}`}, get: () => `Bearer ${token}`}
				: {connectionParams: {authorization: token}};
		const context = new ExecutionContextHost([null, {}, {req}, {operation: {operation}}], AuthService, auth.getInitialization);
		return module.get(GqlAuthenticationGuard).canActivate(context);
	};

	/** Check both access paths and refresh against the same session. */
	const expectRejected = async (tokens: OrchardAuthToken): Promise<void> => {
		await expect(access(tokens.access_token, 'query')).rejects.toThrow('AuthenticationError');
		await expect(access(tokens.access_token, 'subscription')).rejects.toThrow('AuthenticationError');
		await expect(auth.refreshToken(tokens.refresh_token)).rejects.toThrow(UnauthorizedException);
	};

	/** Sign in to the initialized account on another device. */
	const signIn = (): Promise<OrchardAuthToken> => module.get(AuthAuthenticationService).authenticate('login', credentials);

	it('starts live sessions on initialization and invite sign-up', async () => {
		const invite = await module.get(InviteService).createInvite(user_id);
		const signup = await module.get(AuthSignupService).signup('signup', {name: 'reader', password: 'password', key: invite.token});
		for (const tokens of [first, signup]) {
			await expect(access(tokens.access_token, 'query')).resolves.toBe(true);
			await expect(access(tokens.access_token, 'subscription')).resolves.toBe(true);
			const {sid, exp} = jwt.verify<JwtPayload>(tokens.refresh_token);
			expect(jwt.verify<JwtPayload>(tokens.access_token).sid).toBe(sid);
			expect(await db.getRepository(UserSession).findOneByOrFail({id: sid})).toMatchObject({expires_at: exp, ended_at: null});
		}
	});

	it('returns an authentication error when the account changes during sign-in', async () => {
		const validate = users.validatePassword.bind(users);
		jest.spyOn(users, 'validatePassword').mockImplementationOnce(async (user, password) => {
			const valid = await validate(user, password);
			await users.updateUser(user.id, {active: false});
			return valid;
		});
		await expect(signIn()).rejects.toThrow('AuthenticationError');
		expect(await db.getRepository(UserSession).count()).toBe(1);
	});

	it('signs out one device and keeps the other signed in', async () => {
		const second = await signIn();
		expect(await auth.revokeToken(first.refresh_token)).toBe(true);
		await expectRejected(first);
		expect(await db.getRepository(UserSession).countBy({end_reason: UserSessionEndReason.SIGNED_OUT})).toBe(1);
		await expect(access(second.access_token, 'query')).resolves.toBe(true);
		const rotated = await auth.refreshToken(second.refresh_token);
		await expect(access(rotated.access_token, 'subscription')).resolves.toBe(true);
	});

	it('ends both sessions on deactivation and keeps them ended after activation', async () => {
		const second = await signIn();
		await users.updateUser(user_id, {active: false});
		expect(await db.getRepository(UserSession).countBy({end_reason: UserSessionEndReason.DEACTIVATED})).toBe(2);
		await expectRejected(first);
		await expectRejected(second);
		await users.updateUser(user_id, {active: true});
		await expectRejected(first);
		await expectRejected(second);
		await expect(access((await signIn()).access_token, 'query')).resolves.toBe(true);
	});

	it('preserves deactivation during a simultaneous profile edit', async () => {
		await Promise.all([users.updateUser(user_id, {active: false}), users.updateUser(user_id, {name: 'renamed'})]);
		expect(await users.getUserById(user_id)).toMatchObject({name: 'renamed', active: false});
		await expectRejected(first);
	});

	it.each(['commit', 'rollback'])('shares another SQLite writer’s %s', async (outcome) => {
		const {sid, exp} = jwt.verify<JwtPayload>(first.refresh_token);
		jest.mocked(Date.now).mockReturnValue(Date.now() + 60000);
		const writer = db.createQueryRunner();
		await writer.startTransaction();
		try {
			await writer.manager.update(User, user_id, {label: 'edited'});
			const second = await signIn();
			const rotated = await auth.refreshToken(first.refresh_token);
			expect(jwt.verify<JwtPayload>(rotated.refresh_token)).toMatchObject({sid, exp: exp + 60});
			await expect(access(rotated.access_token, 'query')).resolves.toBe(true);
			await expect(access(second.access_token, 'query')).resolves.toBe(true);
			await users.updateUser(user_id, {active: false});
			expect(await db.manager.countBy(UserSession, {end_reason: UserSessionEndReason.DEACTIVATED})).toBe(2);
			expect(await db.manager.count(TokenBlacklist)).toBe(1);
			if (outcome === 'commit') await writer.commitTransaction();
			else await writer.rollbackTransaction();
		} finally {
			await writer.release();
		}
		const committed = outcome === 'commit';
		expect(await users.getUserById(user_id)).toMatchObject({active: !committed});
		expect(await db.manager.count(UserSession)).toBe(committed ? 2 : 1);
		expect(await db.manager.count(TokenBlacklist)).toBe(committed ? 1 : 0);
		expect(await db.manager.findOneByOrFail(UserSession, {id: sid})).toMatchObject({
			expires_at: committed ? exp + 60 : exp,
			end_reason: committed ? UserSessionEndReason.DEACTIVATED : null,
		});
	});

	it('keeps the token retired when sign-out cannot end the session', async () => {
		await db.query('CREATE TRIGGER skip_end BEFORE UPDATE ON user_sessions BEGIN SELECT RAISE(IGNORE); END');
		await expect(auth.revokeToken(first.refresh_token)).rejects.toThrow(UnauthorizedException);
		await db.query('DROP TRIGGER skip_end');
		await expect(auth.refreshToken(first.refresh_token)).rejects.toThrow(UnauthorizedException);
	});

	it('distinguishes a database failure from a rejected refresh at the API', async () => {
		const api = module.get(AuthAuthenticationService);
		await db.query("CREATE TRIGGER fail_insert BEFORE INSERT ON token_blacklist BEGIN SELECT RAISE(ABORT, 'insert failed'); END");
		await expect(api.refreshAuthentication('refresh', first.refresh_token)).rejects.toThrow('UserError');
		await db.query('DROP TRIGGER fail_insert');
		await expect(api.refreshAuthentication('refresh', first.refresh_token)).resolves.toBeDefined();
		await expect(api.refreshAuthentication('refresh', first.refresh_token)).rejects.toThrow('AuthenticationExpiredError');
	});

	it('keeps the user inactive and retries ending sessions on repeated deactivation', async () => {
		await db.query("CREATE TRIGGER fail_end BEFORE UPDATE ON user_sessions BEGIN SELECT RAISE(ABORT, 'end failed'); END");
		await expect(users.updateUser(user_id, {active: false})).rejects.toThrow('end failed');
		expect(await users.getUserById(user_id)).toMatchObject({active: false});
		await expectRejected(first);
		await db.query('DROP TRIGGER fail_end');
		await users.updateUser(user_id, {active: false});
		expect(await db.manager.countBy(UserSession, {end_reason: UserSessionEndReason.DEACTIVATED})).toBe(1);
	});

	it('finishes interrupted deactivation before allowing activation', async () => {
		await db.query('CREATE TRIGGER skip_end BEFORE UPDATE ON user_sessions BEGIN SELECT RAISE(IGNORE); END');
		await expect(users.updateUser(user_id, {active: false})).rejects.toThrow();
		await expect(users.updateUser(user_id, {active: true})).rejects.toThrow();
		expect(await users.getUserById(user_id)).toMatchObject({active: false});
		await db.query('DROP TRIGGER skip_end');
		await users.updateUser(user_id, {active: true});
		await expectRejected(first);
		const second = await signIn();
		await users.updateUser(user_id, {active: true, label: 'updated'});
		await expect(access(second.access_token, 'query')).resolves.toBe(true);
	});

	it('rejects activation when deactivation starts after cleanup', async () => {
		jest.spyOn(module.get(UserSessionService), 'endInactiveUserSessions').mockImplementationOnce(async () => {
			await db.getRepository(User).update(user_id, {active: false});
		});
		await expect(users.updateUser(user_id, {active: true})).rejects.toThrow('deactivation in progress');
		await expectRejected(first);
	});

	it('requires a session id on both token types', async () => {
		await expectRejected({
			access_token: jwt.sign({sub: user_id, type: 'access'}, {expiresIn: 60}),
			refresh_token: jwt.sign({sub: user_id, type: 'refresh'}, {expiresIn: 60}),
		});
	});

	it('requires an expiry even when the signed session id is valid', async () => {
		const {sub, sid} = jwt.verify<JwtPayload>(first.access_token);
		await expectRejected({
			access_token: jwt.sign({sub, sid, type: 'access'}),
			refresh_token: jwt.sign({sub, sid, type: 'refresh'}),
		});
		expect(await db.getRepository(TokenBlacklist).count()).toBe(0);
	});

	it('requires an active user even when the session is live', async () => {
		await db.getRepository(User).update(user_id, {active: false});
		await expectRejected(first);
	});

	it('rejects both tokens when their session expires', async () => {
		await db.getRepository(UserSession).update({user_id}, {expires_at: Math.floor(Date.now() / 1000)});
		await expectRejected(first);
	});

	it('refreshes two devices independently at the same time', async () => {
		const second = await signIn();
		const rotated = await Promise.all([auth.refreshToken(first.refresh_token), auth.refreshToken(second.refresh_token)]);
		for (const tokens of rotated) await expect(access(tokens.access_token, 'query')).resolves.toBe(true);
		expect(await db.getRepository(TokenBlacklist).count()).toBe(2);
	});

	it('rotates a token only once across simultaneous and later requests', async () => {
		/** Submit the original refresh token again. */
		const rotate = (): Promise<OrchardAuthToken> => auth.refreshToken(first.refresh_token);
		const results = await Promise.allSettled([rotate(), rotate()]);
		expect(results.filter((result) => result.status === 'rejected')).toEqual([
			{status: 'rejected', reason: expect.any(UnauthorizedException)},
		]);
		const winner = results.find((result) => result.status === 'fulfilled');
		await expect(rotate()).rejects.toThrow(UnauthorizedException);
		await expect(auth.revokeToken(first.refresh_token)).rejects.toThrow(UnauthorizedException);
		await expect(auth.refreshToken(winner.value.refresh_token)).resolves.toBeDefined();
	});

	it('keeps the token retired if signing fails after the session update', async () => {
		jest.spyOn(jwt, 'signAsync').mockRejectedValueOnce(new Error('Signing failed'));
		await expect(auth.refreshToken(first.refresh_token)).rejects.toThrow('Signing failed');
		await expect(auth.refreshToken(first.refresh_token)).rejects.toThrow(UnauthorizedException);
	});
});

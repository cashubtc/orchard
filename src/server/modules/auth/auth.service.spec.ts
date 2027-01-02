/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {UnauthorizedException} from '@nestjs/common';
/* Vendor Dependencies */
import {ConfigService} from '@nestjs/config';
import {JwtService} from '@nestjs/jwt';
import {getRepositoryToken} from '@nestjs/typeorm';
/* Application Dependencies */
import {SessionStartError, UserSessionService} from '#server/modules/user/user-session.service';
import {UserService} from '#server/modules/user/user.service';
import type {User} from '#server/modules/user/user.entity';
import {UserRole} from '#server/modules/user/user.enums';
/* Local Dependencies */
import {AuthService} from './auth.service.js';
import type {JwtPayload} from './auth.types.js';
import {TokenBlacklist} from './token-blacklist.entity.js';

describe('AuthService', () => {
	let authService: AuthService;
	let jwtService: jest.Mocked<JwtService>;
	let sessions: jest.Mocked<UserSessionService>;
	let userService: jest.Mocked<UserService>;
	const insert = jest.fn().mockResolvedValue([{id: 'token'}]);
	let tokenBlacklistRepository: {delete: jest.Mock};
	let configService: jest.Mocked<ConfigService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				AuthService,
				{
					provide: UserSessionService,
					useValue: {
						startSession: jest.fn().mockResolvedValue({id: 's1'}),
						refreshSession: jest.fn().mockResolvedValue(true),
						signOut: jest.fn().mockResolvedValue(true),
						getLiveSessionUser: jest.fn().mockResolvedValue({id: '1', name: 'Admin', role: UserRole.ADMIN, active: true}),
					},
				},
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: JwtService, useValue: {signAsync: jest.fn(), verifyAsync: jest.fn()}},
				{
					provide: UserService,
					useValue: {
						getUserById: jest.fn().mockResolvedValue({id: '1', name: 'Admin', role: UserRole.ADMIN, active: true}),
						validatePassword: jest.fn().mockResolvedValue(true),
						getUserCount: jest.fn().mockResolvedValue(1),
					},
				},
				{
					provide: getRepositoryToken(TokenBlacklist),
					useValue: {
						query: insert,
						delete: jest.fn().mockResolvedValue({affected: 0}),
					},
				},
			],
		}).compile();

		authService = module.get<AuthService>(AuthService);
		configService = module.get(ConfigService);

		jwtService = module.get(JwtService);
		userService = module.get(UserService);
		sessions = module.get(UserSessionService);
		tokenBlacklistRepository = module.get(getRepositoryToken(TokenBlacklist));
	});

	afterEach(() => {
		jest.clearAllMocks();
	});

	it('should be defined', () => {
		expect(authService).toBeDefined();
	});

	it('getToken returns tokens when password matches', async () => {
		jwtService.signAsync.mockResolvedValueOnce('a');
		jwtService.signAsync.mockResolvedValueOnce('r');
		const result = await authService.getToken('1', 'password');
		expect(result).toEqual({access_token: 'a', refresh_token: 'r'});
	});

	it('rejects refresh if the session ended or expired before the update', async () => {
		jwtService.verifyAsync.mockResolvedValue({type: 'refresh', sub: '1', sid: 's1', exp: Math.floor(Date.now() / 1000) + 900});
		sessions.refreshSession.mockResolvedValueOnce(false);
		await expect(authService.refreshToken('refresh')).rejects.toThrow(UnauthorizedException);
		expect(jwtService.signAsync).not.toHaveBeenCalled();
	});

	it('asks the user to sign in again if the account changed during sign-in', async () => {
		sessions.startSession.mockRejectedValueOnce(new SessionStartError());
		await expect(authService.getToken('1', 'password')).rejects.toThrow(UnauthorizedException);
		expect(jwtService.signAsync).not.toHaveBeenCalled();
	});

	it('getToken throws UnauthorizedException on bad password', async () => {
		userService.validatePassword.mockResolvedValueOnce(false);
		await expect(authService.getToken('1', 'wrong_password')).rejects.toBeInstanceOf(UnauthorizedException);
	});

	it('refreshToken issues new tokens when valid', async () => {
		const now = Math.floor(Date.now() / 1000);
		jwtService.verifyAsync.mockResolvedValue({
			type: 'refresh',
			sub: '1',
			sid: 's1',
			username: 'Admin',
			role: UserRole.ADMIN,
			exp: now + 86400,
		});
		jwtService.signAsync.mockResolvedValueOnce('a2');
		jwtService.signAsync.mockResolvedValueOnce('r2');
		const result = await authService.refreshToken('refresh');
		expect(result).toEqual({access_token: 'a2', refresh_token: 'r2'});
		// Verify old token was blacklisted (due to rotation)
		expect(insert).toHaveBeenCalled();
	});

	it('revokeToken adds token to blacklist for valid refresh token', async () => {
		const now = Math.floor(Date.now() / 1000);
		jwtService.verifyAsync.mockResolvedValue({
			type: 'refresh',
			sub: '1',
			sid: 's1',
			username: 'Admin',
			role: UserRole.ADMIN,
			exp: now + 86400,
		});
		const ok = await authService.revokeToken('refresh');
		expect(ok).toBe(true);
		expect(sessions.signOut).toHaveBeenCalledWith('s1', '1');
		expect(insert.mock.calls[0][1]).toEqual([expect.any(String), expect.any(String), '1', now + 86400, expect.any(Number)]);
	});

	it('validateAccessToken returns payload when valid', async () => {
		jwtService.verifyAsync.mockResolvedValue({exp: Math.floor(Date.now() / 1000) + 900, type: 'access', sub: '1', sid: 's1'});
		const payload = await authService.validateAccessToken('access');
		expect(payload.sub).toBe('1');
	});

	describe('getAuthenticatedUser', () => {
		const payload: JwtPayload = {
			sub: '1',
			sid: 's1',
			username: 'Admin',
			role: UserRole.ADMIN,
			exp: Math.floor(Date.now() / 1000) + 900,
			type: 'access',
		};

		it('returns the stored user the token was issued to', async () => {
			const stored_user = {id: '1', name: 'Admin', role: UserRole.READER, active: true};
			sessions.getLiveSessionUser.mockResolvedValueOnce(stored_user as User);

			await expect(authService.getAuthenticatedUser(payload)).resolves.toBe(stored_user);
			expect(sessions.getLiveSessionUser).toHaveBeenCalledWith('s1', '1');
		});

		it('rejects when there is no live session with an active user', async () => {
			sessions.getLiveSessionUser.mockResolvedValueOnce(null);
			await expect(authService.getAuthenticatedUser(payload)).rejects.toBeInstanceOf(UnauthorizedException);
		});

		it('rejects a token without a subject', async () => {
			const no_sub_payload = {...payload, sub: undefined};
			await expect(authService.getAuthenticatedUser(no_sub_payload)).rejects.toBeInstanceOf(UnauthorizedException);
			expect(sessions.getLiveSessionUser).not.toHaveBeenCalled();
		});
	});

	describe('Token Blacklist Security', () => {
		it('should reject blacklisted refresh token', async () => {
			jwtService.verifyAsync.mockResolvedValue({type: 'refresh', sub: '1', sid: 's1', exp: Math.floor(Date.now() / 1000) + 900});
			insert.mockResolvedValueOnce([]);
			await expect(authService.refreshToken('blacklisted-token')).rejects.toThrow(UnauthorizedException);
			expect(sessions.refreshSession).not.toHaveBeenCalled();
		});

		it('should hash tokens before storing', async () => {
			const now = Math.floor(Date.now() / 1000);
			jwtService.verifyAsync.mockResolvedValue({
				type: 'refresh',
				sub: '1',
				sid: 's1',
				exp: now + 86400,
			});

			await authService.revokeToken('my-secret-token');

			expect(insert.mock.calls[0][1][1]).toMatch(/^[a-f0-9]{64}$/);
		});

		it('should clean up expired tokens', async () => {
			tokenBlacklistRepository.delete.mockResolvedValue({affected: 3});

			const count = await authService.cleanupExpiredTokens();

			expect(count).toBe(3);
			expect(tokenBlacklistRepository.delete).toHaveBeenCalled();
		});

		it('should prevent token type confusion', async () => {
			jwtService.verifyAsync.mockResolvedValue({
				exp: Math.floor(Date.now() / 1000) + 900,
				type: 'access', // Wrong type for revokeToken
				sub: '1',
				sid: 's1',
			});

			await expect(authService.revokeToken('access-token-used-as-refresh')).rejects.toThrow('Invalid token type');
		});

		it('should reject tokens for inactive users', async () => {
			const now = Math.floor(Date.now() / 1000);
			jwtService.verifyAsync.mockResolvedValue({
				type: 'refresh',
				sub: '1',
				sid: 's1',
				exp: now + 86400,
			});
			sessions.getLiveSessionUser.mockResolvedValueOnce(null);
			await expect(authService.refreshToken('valid-token')).rejects.toThrow(UnauthorizedException);
			expect(jwtService.signAsync).not.toHaveBeenCalled();
		});
	});

	/* *******************************************************
		Setup Key Validation
	******************************************************** */

	describe('validateSetupKey', () => {
		it('should return true when setup key matches server.setup_key', async () => {
			configService.get.mockReturnValue('my-setup-key');
			const result = await authService.validateSetupKey('my-setup-key');
			expect(result).toBe(true);
			expect(configService.get).toHaveBeenCalledWith('server.setup_key');
		});

		it('should return false when setup key does not match', async () => {
			configService.get.mockReturnValue('correct-key');
			const result = await authService.validateSetupKey('wrong-key');
			expect(result).toBe(false);
		});

		it('should throw UnauthorizedException when setup key is empty', async () => {
			await expect(authService.validateSetupKey('')).rejects.toBeInstanceOf(UnauthorizedException);
		});

		it('should return false when server has no setup key configured', async () => {
			configService.get.mockReturnValue(undefined);
			const result = await authService.validateSetupKey('any-key');
			expect(result).toBe(false);
		});
	});
});

/* Core Dependencies */
import {Injectable, UnauthorizedException, Logger} from '@nestjs/common';
import {JwtService} from '@nestjs/jwt';
import {ConfigService} from '@nestjs/config';
import * as crypto from 'crypto';
/* Vendor Dependencies */
import {InjectRepository} from '@nestjs/typeorm';
import {Repository, LessThan} from 'typeorm';
import {DateTime} from 'luxon';
/* Application Dependencies */
import {SessionStartError, UserSessionService} from '#server/modules/user/user-session.service';
import {UserService} from '#server/modules/user/user.service';
import type {User} from '#server/modules/user/user.entity';
/* Local Dependencies */
import type {OrchardAuthToken, JwtPayload, RefreshTokenPayload} from './auth.types.js';
import {TokenBlacklist} from './token-blacklist.entity.js';

@Injectable()
export class AuthService {
	private readonly logger = new Logger(AuthService.name);

	private readonly token_ttl = 15 * 60;
	private readonly refresh_ttl = 7 * 24 * 60 * 60;

	constructor(
		private configService: ConfigService,
		private jwtService: JwtService,
		private userService: UserService,
		private readonly userSessionService: UserSessionService,
		@InjectRepository(TokenBlacklist)
		private tokenBlacklistRepository: Repository<TokenBlacklist>,
	) {}

	/**
	 * Hash a token for secure storage
	 * @param {string} token - JWT token to hash
	 * @returns {string} SHA-256 hash of the token
	 */
	private hashToken(token: string): string {
		return crypto.createHash('sha256').update(token).digest('hex');
	}

	/** Start a session after checking the user's credentials. */
	public async getToken(id: string, password: string): Promise<OrchardAuthToken> {
		const user = await this.userService.getUserById(id);
		if (!user) throw new UnauthorizedException('Invalid user');
		if (!user.active) throw new UnauthorizedException('User account has been deactivated');
		const valid = await this.userService.validatePassword(user, password);
		if (!valid) throw new UnauthorizedException('Invalid username or password');
		try {
			const expires_at = DateTime.now().toUnixInteger() + this.refresh_ttl;
			const session = await this.userSessionService.startSession(user, expires_at);
			return this.issueTokens(user, session.id, expires_at);
		} catch (error) {
			if (error instanceof SessionStartError) throw new UnauthorizedException('Account changed. Sign in again');
			throw error;
		}
	}

	/** Sign both tokens for the same session, using its exact expiry for the refresh token. */
	private async issueTokens(user: User, sid: string, exp: number): Promise<OrchardAuthToken> {
		const claims = {sub: user.id, sid, username: user.name, role: user.role};
		const access_payload: JwtPayload = {...claims, type: 'access', exp: DateTime.now().toUnixInteger() + this.token_ttl};
		const refresh_payload: RefreshTokenPayload = {...claims, type: 'refresh', exp};
		const [access_token, refresh_token] = await Promise.all([
			this.jwtService.signAsync(access_payload),
			this.jwtService.signAsync(refresh_payload, {jwtid: crypto.randomUUID()}),
		]);
		return {access_token, refresh_token};
	}

	/** Rotate a refresh token and extend its live session to the new expiry. */
	public async refreshToken(refresh_token: string): Promise<OrchardAuthToken> {
		const {sid, user} = await this.consumeRefreshToken(refresh_token);
		const expires_at = DateTime.now().toUnixInteger() + this.refresh_ttl;
		const refreshed = await this.userSessionService.refreshSession(sid, user.id, expires_at);
		if (!refreshed) throw new UnauthorizedException('Session ended or expired');
		return this.issueTokens(user, sid, expires_at);
	}

	/** End only the session associated with the current refresh token. */
	public async revokeToken(refresh_token: string): Promise<boolean> {
		const {sid, user} = await this.consumeRefreshToken(refresh_token);
		const ended = await this.userSessionService.signOut(sid, user.id);
		if (!ended) throw new UnauthorizedException('Session ended or expired');
		return true;
	}

	/** Only the request that retires the token can change the session. */
	private async consumeRefreshToken(token: string): Promise<{sid: string; user: User}> {
		let payload: RefreshTokenPayload;
		try {
			payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(token);
		} catch {
			throw new UnauthorizedException('Invalid refresh token');
		}
		if (payload.type !== 'refresh') throw new UnauthorizedException('Invalid token type');
		const user = await this.getAuthenticatedUser(payload);
		const inserted: Pick<TokenBlacklist, 'id'>[] = await this.tokenBlacklistRepository.query(
			`INSERT INTO "token_blacklist" ("id", "token_hash", "user_id", "expires_at", "revoked_at")
			VALUES (?, ?, ?, ?, ?) ON CONFLICT ("token_hash") DO NOTHING RETURNING "id"`,
			[crypto.randomUUID(), this.hashToken(token), payload.sub, payload.exp, DateTime.now().toUnixInteger()],
		);
		if (inserted.length !== 1) throw new UnauthorizedException('Token has been revoked');
		return {sid: payload.sid, user};
	}

	/**
	 * Clean up expired tokens from blacklist (call periodically via cron)
	 * @returns {Promise<number>} number of tokens removed
	 */
	public async cleanupExpiredTokens(): Promise<number> {
		const now = Math.floor(DateTime.now().toSeconds());
		const result = await this.tokenBlacklistRepository.delete({
			expires_at: LessThan(now),
		});
		return result.affected || 0;
	}

	public async validateSetupKey(setup_key: string): Promise<boolean> {
		if (!setup_key) throw new UnauthorizedException('No setup key provided');
		const key = this.configService.get('server.setup_key');
		if (setup_key !== key) return false;
		return true;
	}

	public async validateAccessToken(access_token: string): Promise<JwtPayload> {
		if (!access_token) throw new UnauthorizedException('No access token provided');
		try {
			const payload = await this.jwtService.verifyAsync<JwtPayload>(access_token);
			if (payload.type !== 'access') throw new UnauthorizedException('Invalid token type - access token required');
			return payload;
		} catch (error) {
			this.logger.debug(`Error validating access token: ${error.message}`);
			if (error instanceof UnauthorizedException) throw error;
			throw new UnauthorizedException('Invalid access token');
		}
	}

	/**
	 * Load the active user of a verified token's live session
	 * @param {JwtPayload} payload - The verified token payload
	 * @returns {Promise<User>} The stored user, if it still exists and is active
	 */
	public async getAuthenticatedUser(payload: JwtPayload): Promise<User> {
		if (typeof payload.sub !== 'string' || !payload.sub) throw new UnauthorizedException('Invalid user');
		if (typeof payload.sid !== 'string' || !payload.sid) throw new UnauthorizedException('Invalid session');
		if (!Number.isSafeInteger(payload.exp) || payload.exp <= DateTime.now().toUnixInteger())
			throw new UnauthorizedException('Invalid expiry');
		const user = await this.userSessionService.getLiveSessionUser(payload.sid, payload.sub);
		if (!user) throw new UnauthorizedException('Invalid or expired session');
		return user;
	}

	public async getInitialization(): Promise<boolean> {
		const user_count = await this.userService.getUserCount();
		return user_count !== 0;
	}
}

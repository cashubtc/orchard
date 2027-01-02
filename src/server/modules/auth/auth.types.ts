/* Application Dependencies */
import {UserRole} from '#server/modules/user/user.enums';

export type OrchardAuthToken = {
	access_token: string;
	refresh_token: string;
};

export type JwtPayload = {
	sub: string;
	sid: string;
	username: string;
	role: UserRole;
	type: 'access' | 'refresh';
	exp: number; // JWT expiration timestamp
	iat?: number; // JWT issued at timestamp
};

export type RefreshTokenPayload = JwtPayload & {type: 'refresh'};

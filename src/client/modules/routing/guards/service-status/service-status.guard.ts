/* Core Dependencies */
import {inject} from '@angular/core';
import type {CanMatchFn} from '@angular/router';
/* Vendor Dependencies */
import {catchError, defer, map, of, retry, switchMap, throwError, timer, type Observable} from 'rxjs';
/* Application Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
import {ConfigService} from '@client/modules/config/services/config.service';
import {isAuthRedirectError} from '@client/modules/error/helpers/error.helpers';

/** Load the server's service flags before interior routes match, so every guard below reads them. */
export const serviceStatusGuard: CanMatchFn = () => {
	const authService = inject(AuthService);
	const configService = inject(ConfigService);
	if (configService.status_loaded()) return true;
	const is_authenticated = authService.isAuthenticated();
	// Without a session the activation guards redirect to login; querying first would only log a server error
	if (!is_authenticated && !authService.getRefreshToken()) return true;
	// The interceptor only refreshes requests that carried a token, so renew the session before querying
	const session$: Observable<unknown> = is_authenticated ? of(null) : authService.refreshToken();
	const status$ = defer(() => configService.loadStatus()).pipe(
		// Ride out a restart or network blip; session failures go straight to the interceptor's redirect
		retry({count: 2, delay: (error: unknown) => (isAuthRedirectError(error) ? throwError(() => error) : timer(1000))}),
	);
	return session$.pipe(
		switchMap(() => status$),
		map(() => true),
		// A failed refresh is left to authenticationGuard; a failed load is kept by ConfigService and retried next navigation
		catchError(() => of(true)),
	);
};

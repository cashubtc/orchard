/* Core Dependencies */
import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {map, catchError, of} from 'rxjs';
/* Application Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
import {isAuthRedirectError} from '@client/modules/error/helpers/error.helpers';

export const authenticationGuard: CanActivateFn = (_, state) => {
	const authService = inject(AuthService);
	const router = inject(Router);
	if (authService.isAuthenticated()) return true;
	return authService.refreshToken().pipe(
		map(() => true),
		catchError((error: unknown) => {
			if (isAuthRedirectError(error)) return of(false);
			// On the first navigation there is no previous page to fall back to.
			if (authService.getRefreshToken() && router.lastSuccessfulNavigation()) return of(false);
			const current_url = state.url;
			router.navigate(['/auth'], {
				state: {interior_destination: current_url},
			});
			return of(false);
		}),
	);
};

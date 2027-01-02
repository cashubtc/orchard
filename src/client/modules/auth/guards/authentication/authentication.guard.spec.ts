/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import {ActivatedRouteSnapshot, Router, RouterStateSnapshot} from '@angular/router';
/* Vendor Dependencies */
import {firstValueFrom, isObservable, throwError} from 'rxjs';
/* Application Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
/* Local Dependencies */
import {authenticationGuard} from './authentication.guard';

describe('authenticationGuard', () => {
	/** Run the guard for a protected destination while the access token is expired. */
	async function checkDestination(error: unknown): Promise<void> {
		const auth = TestBed.inject(AuthService);
		spyOn(auth, 'isAuthenticated').and.returnValue(false);
		spyOn(auth, 'refreshToken').and.returnValue(throwError(() => error));
		const result = TestBed.runInInjectionContext(() =>
			authenticationGuard({} as ActivatedRouteSnapshot, {url: '/settings'} as RouterStateSnapshot),
		);
		expect(await (isObservable(result) ? firstValueFrom(result) : result)).toBeFalse();
	}

	it('keeps the intended destination reachable on an initial refresh failure', async () => {
		spyOn(TestBed.inject(AuthService), 'getRefreshToken').and.returnValue('refresh');
		const navigate = spyOn(TestBed.inject(Router), 'navigate');
		await checkDestination(new Error('Offline'));
		expect(navigate).toHaveBeenCalledOnceWith(['/auth'], {state: {interior_destination: '/settings'}});
	});

	it('leaves the current page open on a temporary refresh failure', async () => {
		const router = TestBed.inject(Router);
		router.resetConfig([{path: 'current', children: []}]);
		await router.navigate(['/current']);
		spyOn(TestBed.inject(AuthService), 'getRefreshToken').and.returnValue('refresh');
		const navigate = spyOn(router, 'navigate');
		await checkDestination(new Error('Offline'));
		expect(navigate).not.toHaveBeenCalled();
	});

	it('leaves the redirect to the interceptor when the server rejects renewal', async () => {
		const navigate = spyOn(TestBed.inject(Router), 'navigate');
		await checkDestination({type: 'refresh_error'});
		expect(navigate).not.toHaveBeenCalled();
	});
});

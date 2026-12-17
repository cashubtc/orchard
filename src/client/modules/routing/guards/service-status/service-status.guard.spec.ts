/* Core Dependencies */
import {signal} from '@angular/core';
import {TestBed, fakeAsync, tick} from '@angular/core/testing';
import type {CanMatchFn, PartialMatchRouteSnapshot, Route, UrlSegment} from '@angular/router';
/* Vendor Dependencies */
import {firstValueFrom, NEVER, of, throwError, timeout, type Observable} from 'rxjs';
/* Application Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
import {ConfigService} from '@client/modules/config/services/config.service';
/* Local Dependencies */
import {serviceStatusGuard} from './service-status.guard';

describe('serviceStatusGuard', () => {
	const executeGuard: CanMatchFn = (...guardParameters) => TestBed.runInInjectionContext(() => serviceStatusGuard(...guardParameters));
	const load_status = jasmine.createSpy('loadStatus');
	const status_loaded = signal<boolean>(false);
	const auth = {
		isAuthenticated: jasmine.createSpy('isAuthenticated'),
		getRefreshToken: jasmine.createSpy('getRefreshToken'),
		refreshToken: jasmine.createSpy('refreshToken'),
	};

	/** Run the guard as the router would for the root route. */
	function match(): Observable<boolean> {
		return executeGuard({} as Route, [] as UrlSegment[], {} as PartialMatchRouteSnapshot) as Observable<boolean>;
	}

	beforeEach(() => {
		load_status.calls.reset();
		auth.refreshToken.calls.reset();
		status_loaded.set(false);
		auth.isAuthenticated.and.returnValue(true);
		auth.getRefreshToken.and.returnValue(null);
		TestBed.configureTestingModule({
			providers: [
				{provide: ConfigService, useValue: {loadStatus: load_status, status_loaded}},
				{provide: AuthService, useValue: auth},
			],
		});
	});

	it('loads service flags before matching', async () => {
		load_status.and.returnValue(of(undefined));
		expect(await firstValueFrom(match())).toBeTrue();
		expect(load_status).toHaveBeenCalledTimes(1);
	});

	it('matches at once when flags are already loaded', () => {
		status_loaded.set(true);
		expect(match() as unknown).toBeTrue();
		expect(load_status).not.toHaveBeenCalled();
	});

	it('leaves session failures to the interceptor without retrying', async () => {
		load_status.and.returnValue(throwError(() => ({type: 'auth_error'})));
		expect(await firstValueFrom(match())).toBeTrue();
		expect(load_status).toHaveBeenCalledTimes(1);
	});

	it('retries a transient failure before matching', fakeAsync(() => {
		load_status.and.returnValues(
			throwError(() => new Error('502')),
			of(undefined),
		);
		let matched: boolean | undefined;
		match().subscribe((value) => (matched = value));
		tick(1000);
		expect(matched).toBeTrue();
		expect(load_status).toHaveBeenCalledTimes(2);
	}));

	it('still matches after the retries fail', fakeAsync(() => {
		load_status.and.returnValue(throwError(() => new Error('502')));
		let matched: boolean | undefined;
		match().subscribe((value) => (matched = value));
		tick(2000);
		expect(matched).toBeTrue();
		expect(load_status).toHaveBeenCalledTimes(3);
	}));

	it('retries a status attempt that timed out', fakeAsync(() => {
		load_status.and.returnValues(NEVER.pipe(timeout(15000)), of(undefined));
		let matched: boolean | undefined;
		match().subscribe((value) => (matched = value));
		tick(15000);
		expect(matched).toBeUndefined();
		tick(1000);
		expect(matched).toBeTrue();
		expect(load_status).toHaveBeenCalledTimes(2);
	}));

	it('does not refresh while the access token is valid', async () => {
		load_status.and.returnValue(of(undefined));
		await firstValueFrom(match());
		expect(auth.refreshToken).not.toHaveBeenCalled();
	});

	it('refreshes the session before loading when only the refresh token is usable', async () => {
		auth.isAuthenticated.and.returnValue(false);
		auth.getRefreshToken.and.returnValue('refresh-token');
		auth.refreshToken.and.returnValue(of({}));
		let refreshed_first = false;
		load_status.and.callFake(() => {
			refreshed_first = auth.refreshToken.calls.count() === 1;
			return of(undefined);
		});
		expect(await firstValueFrom(match())).toBeTrue();
		expect(refreshed_first).toBeTrue();
		expect(load_status).toHaveBeenCalledTimes(1);
	});

	it('matches without loading or retrying when the refresh fails', async () => {
		auth.isAuthenticated.and.returnValue(false);
		auth.getRefreshToken.and.returnValue('refresh-token');
		auth.refreshToken.and.returnValue(throwError(() => new Error('refresh failed')));
		expect(await firstValueFrom(match())).toBeTrue();
		expect(auth.refreshToken).toHaveBeenCalledTimes(1);
		expect(load_status).not.toHaveBeenCalled();
	});

	it('skips the query without a session', () => {
		auth.isAuthenticated.and.returnValue(false);
		expect(match() as unknown).toBeTrue();
		expect(load_status).not.toHaveBeenCalled();
	});
});

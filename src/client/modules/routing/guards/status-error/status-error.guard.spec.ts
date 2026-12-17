/* Core Dependencies */
import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import type {CanMatchFn, PartialMatchRouteSnapshot, Route, UrlSegment} from '@angular/router';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import type {OrchardError} from '@client/modules/error/types/error.types';
/* Local Dependencies */
import {statusErrorGuard} from './status-error.guard';

describe('statusErrorGuard', () => {
	const executeGuard: CanMatchFn = (...guardParameters) => TestBed.runInInjectionContext(() => statusErrorGuard(...guardParameters));

	const status_error = signal<OrchardError | null>(null);
	const route = {} as Route;
	const segments = [] as UrlSegment[];
	const current_snapshot = {} as PartialMatchRouteSnapshot;

	beforeEach(() => {
		status_error.set(null);
		TestBed.configureTestingModule({
			providers: [{provide: ConfigService, useValue: {status_error}}],
		});
	});

	it('should hold every URL while the service status load has failed', () => {
		status_error.set({message: 'OrchardConnectionError', code: 0});
		expect(executeGuard(route, segments, current_snapshot)).toBeTrue();
	});

	it('should let section routes match once the status has loaded', () => {
		expect(executeGuard(route, segments, current_snapshot)).toBeFalse();
	});
});

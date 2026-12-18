/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import type {ActivatedRouteSnapshot, ResolveFn, RouterStateSnapshot} from '@angular/router';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {toServiceConfigError} from '@client/modules/error/helpers/error.helpers';
import type {OrchardError} from '@client/modules/error/types/error.types';
/* Local Dependencies */
import {serviceConfigErrorResolver} from './service-config-error.resolver';

describe('serviceConfigErrorResolver', () => {
	const executeResolver: ResolveFn<OrchardError | null> = (...resolverParameters) =>
		TestBed.runInInjectionContext(() => serviceConfigErrorResolver(...resolverParameters));

	const config = {
		bitcoin: {enabled: false, error: 'Invalid BITCOIN_TYPE: knots'},
		lightning: {enabled: false, error: null},
		mint: {enabled: false, error: 'MINT_DATABASE not configured'},
	};

	/** Resolve for a section's disabled route. */
	function resolve(section: string): ReturnType<ResolveFn<OrchardError | null>> {
		return executeResolver({data: {section}} as unknown as ActivatedRouteSnapshot, {} as RouterStateSnapshot);
	}

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [{provide: ConfigService, useValue: {config}}],
		});
	});

	it('should resolve the section service config error', () => {
		expect(resolve('bitcoin')).toEqual(toServiceConfigError('Invalid BITCOIN_TYPE: knots'));
		expect(resolve('mint')).toEqual(toServiceConfigError('MINT_DATABASE not configured'));
	});

	it('should resolve null when the section has no config error', () => {
		expect(resolve('lightning')).toBeNull();
	});
});

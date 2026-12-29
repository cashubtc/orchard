/* Core Dependencies */
import {TestBed, fakeAsync, tick} from '@angular/core/testing';
import {HttpClient} from '@angular/common/http';
import {HttpTestingController} from '@angular/common/http/testing';
/* Vendor Dependencies */
import {throwError, TimeoutError} from 'rxjs';
/* Application Dependencies */
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {toOrchardError} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {ConfigServiceStatus} from '@client/modules/config/classes/config-service-status.class';
/* Local Dependencies */
import {ConfigService} from './config.service';
/* Shared Dependencies */
import {type OrchardServiceStatus, ServiceKind, ServiceSource} from '@shared/generated.types';

/** One service's status as the API returns it; lightning on, from the environment, unless overridden. */
function createServiceStatus(overrides: Partial<OrchardServiceStatus> = {}): OrchardServiceStatus {
	return {
		service: ServiceKind.Lightning,
		enabled: true,
		error: null,
		type: null,
		source: ServiceSource.Environment,
		database_type: null,
		metrics: null,
		...overrides,
	};
}

describe('ConfigService', () => {
	let service: ConfigService;
	let http: HttpTestingController;
	const original_config = (window as any).__config__;

	beforeEach(() => {
		(window as any).__config__ = {
			...original_config,
			bitcoin: {enabled: false},
			lightning: {enabled: false},
			taproot_assets: {enabled: false},
			mint: {enabled: false, type: 'cdk', critical_path: '/v1/info', database_type: 'sqlite', metrics: false},
		};
		TestBed.configureTestingModule({});
		service = TestBed.inject(ConfigService);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => {
		http.verify();
		(window as any).__config__ = original_config;
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('fills the existing config shape from service_status', () => {
		let done = false;
		service.loadStatus().subscribe(() => (done = true));
		http.expectOne('/api').flush({
			data: {
				service_status: [
					{
						service: 'bitcoin',
						enabled: true,
						type: 'core',
						source: 'environment',
						database_type: null,
						metrics: null,
						error: null,
					},
					{service: 'lightning', enabled: false, type: null, source: 'none', database_type: null, metrics: null, error: null},
					{
						service: 'taproot_assets',
						enabled: true,
						type: 'tapd',
						source: 'environment',
						database_type: null,
						metrics: null,
						error: null,
					},
					{
						service: 'mint',
						enabled: true,
						type: 'nutshell',
						source: 'environment',
						database_type: 'postgres',
						metrics: false,
						error: null,
					},
				],
			},
		});
		expect(done).toBeTrue();
		expect(service.status_loaded()).toBeTrue();
		expect(service.config.bitcoin).toEqual({enabled: true, error: null});
		expect(service.config.lightning).toEqual({enabled: false, error: null});
		expect(service.config.taproot_assets).toEqual({enabled: true, error: null});
		expect(service.config.mint).toEqual({
			enabled: true,
			error: null,
			type: 'nutshell',
			critical_path: '/v1/info',
			database_type: 'postgres',
			metrics: false,
		});
	});

	it('keeps each held-off service error next to its flag', () => {
		service.loadStatus().subscribe();
		http.expectOne('/api').flush({
			data: {
				service_status: [
					{
						service: 'bitcoin',
						enabled: false,
						type: null,
						source: 'environment',
						database_type: null,
						metrics: null,
						error: 'Invalid BITCOIN_TYPE: knots',
					},
					{
						service: 'lightning',
						enabled: false,
						type: null,
						source: 'environment',
						database_type: null,
						metrics: null,
						error: 'Invalid LIGHTNING_TYPE: eclair',
					},
					{
						service: 'taproot_assets',
						enabled: false,
						type: null,
						source: 'environment',
						database_type: null,
						metrics: null,
						error: 'Invalid TAPROOT_ASSETS_TYPE: litd',
					},
					{
						service: 'mint',
						enabled: false,
						type: null,
						source: 'environment',
						database_type: 'sqlite',
						metrics: false,
						error: 'MINT_DATABASE not configured',
					},
				],
			},
		});
		expect(service.config.bitcoin).toEqual({enabled: false, error: 'Invalid BITCOIN_TYPE: knots'});
		expect(service.config.lightning).toEqual({enabled: false, error: 'Invalid LIGHTNING_TYPE: eclair'});
		expect(service.config.taproot_assets).toEqual({enabled: false, error: 'Invalid TAPROOT_ASSETS_TYPE: litd'});
		expect(service.config.mint).toEqual(jasmine.objectContaining({enabled: false, error: 'MINT_DATABASE not configured'}));
	});

	it('shares one request and skips it once loaded', () => {
		service.loadStatus().subscribe();
		service.loadStatus().subscribe();
		http.expectOne('/api').flush({data: {service_status: []}});
		service.loadStatus().subscribe();
		http.expectNone('/api');
		expect(service.status_loaded()).toBeTrue();
	});

	it('keeps the API error, leaves flags disabled and retries next time', () => {
		let error: unknown = null;
		service.loadStatus().subscribe({error: (failure: unknown) => (error = failure)});
		http.expectOne('/api').flush({data: null, errors: [{message: 'SettingError', extensions: {code: 10001}}]});
		expect(error).toBeInstanceOf(OrchardErrors);
		expect(service.status_error()).toBe((error as unknown as OrchardErrors).errors[0]);
		expect(service.status_loaded()).toBeFalse();
		expect(service.config.mint.enabled).toBeFalse();
		service.loadStatus().subscribe();
		http.expectOne('/api').flush({data: {service_status: []}});
		expect(service.status_error()).toBeNull();
		expect(service.status_loaded()).toBeTrue();
	});

	it('gives up on an unanswered request and asks again on the next call', fakeAsync(() => {
		let error: unknown = null;
		service.loadStatus().subscribe({error: (failure: unknown) => (error = failure)});
		const hung_request = http.expectOne('/api');
		tick(15000);
		expect(error).toBeInstanceOf(TimeoutError);
		expect(hung_request.cancelled).toBeTrue();
		expect(service.status_error()).toEqual(toOrchardError(error));
		service.loadStatus().subscribe();
		http.expectOne('/api').flush({data: {service_status: []}});
		expect(service.status_loaded()).toBeTrue();
	}));

	it('leaves session failures to the auth redirect without showing them', () => {
		spyOn(TestBed.inject(HttpClient), 'post').and.returnValue(throwError(() => ({type: 'auth_error'})));
		service.loadStatus().subscribe({error: () => undefined});
		expect(service.status_error()).toBeNull();
	});

	it('keeps every service as the server reported it, source and error included', () => {
		const services = [
			createServiceStatus({source: ServiceSource.Orchard, type: 'lnd'}),
			createServiceStatus({service: ServiceKind.Mint, enabled: false, error: 'MINT_DATABASE not configured'}),
		];
		expect(service.service_status()).toEqual([]);
		service.loadStatus().subscribe();
		http.expectOne('/api').flush({data: {service_status: services}});
		expect(service.service_status()).toEqual(services.map((status) => jasmine.objectContaining(status)));
	});

	describe('reloadStatus', () => {
		const lightning_on = [createServiceStatus()];
		const lightning_off = [createServiceStatus({enabled: false})];

		/** Finish the first load with lightning on. */
		beforeEach(() => {
			service.loadStatus().subscribe();
			http.expectOne('/api').flush({data: {service_status: lightning_on}});
		});

		it('asks again once loaded and applies the new flags', () => {
			let done = false;
			service.reloadStatus().subscribe(() => (done = true));
			expect(service.status_loaded()).toBeTrue();
			http.expectOne('/api').flush({data: {service_status: lightning_off}});
			expect(done).toBeTrue();
			expect(service.config.lightning.enabled).toBeFalse();
			expect(service.service_status()).toEqual([new ConfigServiceStatus(lightning_off[0])]);
		});

		it('keeps the last known state and gives the caller the error when it fails', () => {
			let error: unknown = null;
			service.reloadStatus().subscribe({error: (failure: unknown) => (error = failure)});
			http.expectOne('/api').flush({data: null, errors: [{message: 'SettingError', extensions: {code: 10001}}]});
			expect(error).toBeInstanceOf(OrchardErrors);
			expect(service.status_error()).toBeNull();
			expect(service.status_loaded()).toBeTrue();
			expect(service.config.lightning.enabled).toBeTrue();
			expect(service.service_status()).toEqual([new ConfigServiceStatus(lightning_on[0])]);
		});

		it('ignores an older reload that answers after a newer one', () => {
			service.reloadStatus().subscribe();
			service.reloadStatus().subscribe();
			const [older, newer] = http.match('/api');
			newer.flush({data: {service_status: lightning_off}});
			older.flush({data: {service_status: lightning_on}});
			expect(service.config.lightning.enabled).toBeFalse();
		});
	});
});

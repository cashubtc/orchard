/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import {HttpTestingController, type TestRequest} from '@angular/common/http/testing';
/* Application Dependencies */
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {ServiceConfigConnection} from '@client/modules/service-config/classes/service-config-connection.class';
/* Local Dependencies */
import {ServiceConfigService} from './service-config.service';
/* Shared Dependencies */
import {ServiceKind, ServiceSource, type OrchardServiceConnection} from '@shared/generated.types';

describe('ServiceConfigService', () => {
	let service: ServiceConfigService;
	let http: HttpTestingController;

	beforeEach(() => {
		service = TestBed.inject(ServiceConfigService);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => http.verify());

	/** The one request for the connections. */
	function expectQuery(): TestRequest {
		return http.expectOne((req) => String(req.body?.query).includes('service_connections'));
	}

	it('returns the connections the server sent', () => {
		const connection: OrchardServiceConnection = {
			service: ServiceKind.Lightning,
			source: ServiceSource.Environment,
			enabled: true,
			fields: [{name: 'host', value: 'lnd.internal', hidden: false, variable: 'LIGHTNING_RPC_HOST'}],
		};
		let result: ServiceConfigConnection[] | undefined;
		service.getServiceConnections().subscribe((value) => (result = value));
		expectQuery().flush({data: {service_connections: [connection]}});
		expect(result).toEqual([new ServiceConfigConnection(connection)]);
		expect(result?.[0].fields[0]).toEqual(jasmine.objectContaining(connection.fields[0]));
	});

	it('passes a refusal to the caller', () => {
		let error: unknown;
		service.getServiceConnections().subscribe({error: (value: unknown) => (error = value)});
		expectQuery().flush({data: null, errors: [{message: 'AuthorizationError', extensions: {code: 10002}}]});
		expect(error).toBeInstanceOf(OrchardErrors);
	});
});

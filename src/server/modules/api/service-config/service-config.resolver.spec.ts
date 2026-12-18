/* Core Dependencies */
import {expect} from '@jest/globals';
import 'reflect-metadata';
/* Application Dependencies */
import type {ServiceConfigService} from '#server/modules/service-config/service-config.service';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import type {ServiceState} from '#server/modules/service-config/types/service-config.types';
/* Local Dependencies */
import {ServiceConfigResolver} from './service-config.resolver.js';
import {OrchardServiceStatus} from './service-config.model.js';

describe('ServiceConfigResolver', () => {
	const state: ServiceState = {
		service: ServiceKind.mint,
		enabled: true,
		type: 'cdk',
		source: ServiceSource.environment,
		database_type: 'sqlite',
		metrics: false,
		error: null,
	};
	const held_off: ServiceState = {
		service: ServiceKind.bitcoin,
		enabled: false,
		type: null,
		source: ServiceSource.environment,
		database_type: null,
		metrics: null,
		error: 'Invalid BITCOIN_TYPE: knots',
	};
	const getStatus = jest.fn();
	let resolver: ServiceConfigResolver;

	beforeEach(() => {
		getStatus.mockReset();
		resolver = new ServiceConfigResolver({getStatus} as unknown as ServiceConfigService);
	});

	it('returns each service status as a GraphQL model', () => {
		getStatus.mockReturnValue([state]);
		const result = resolver.service_status();
		expect(result).toHaveLength(1);
		expect(result[0]).toBeInstanceOf(OrchardServiceStatus);
		expect({...result[0]}).toEqual(state);
	});

	it('carries a held-off service config error', () => {
		getStatus.mockReturnValue([held_off]);
		expect(resolver.service_status()[0].error).toBe('Invalid BITCOIN_TYPE: knots');
	});

	it('is open to any authenticated user', () => {
		expect(Reflect.getMetadata('roles', ServiceConfigResolver.prototype.service_status)).toBeUndefined();
	});
});

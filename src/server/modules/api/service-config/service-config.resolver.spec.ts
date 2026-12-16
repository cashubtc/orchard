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
	};
	const getStatus = jest.fn<() => ServiceState[]>();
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

	it('is open to any authenticated user', () => {
		expect(Reflect.getMetadata('roles', ServiceConfigResolver.prototype.service_status)).toBeUndefined();
	});
});

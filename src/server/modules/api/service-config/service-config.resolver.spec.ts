/* Core Dependencies */
import {expect} from '@jest/globals';
import {type ExecutionContext, Logger} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import 'reflect-metadata';
/* Application Dependencies */
import {GqlAuthorizationGuard} from '#server/modules/auth/guards/authorization.guard';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import type {ServiceConfigService} from '#server/modules/service-config/service-config.service';
import type {ServiceTestService} from '#server/modules/service-config/service-test.service';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckOutcome, ServiceCheckTarget} from '#server/modules/service-config/enums/service-test.enums';
import type {ServiceState} from '#server/modules/service-config/types/service-config.types';
import type {ServiceCheckResult} from '#server/modules/service-config/types/service-test.types';
import {UserRole} from '#server/modules/user/user.enums';
/* Local Dependencies */
import {ServiceConfigResolver} from './service-config.resolver.js';
import {OrchardServiceCheck, OrchardServiceStatus} from './service-config.model.js';
import type {ApiServiceConfigService} from './service-config.service.js';

type AdminOperation = 'service_connection_test' | 'service_connection_update' | 'service_connections';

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
	const check: ServiceCheckResult = {
		target: ServiceCheckTarget.rpc,
		outcome: ServiceCheckOutcome.failed,
		title: 'Access denied',
		address: 'bitcoind:8332',
		diagnostic: 'Bitcoin RPC getblockchaininfo: HTTP 401',
		fields: ['user', 'password'],
		name: null,
		version: null,
		network: null,
		block_height: null,
	};
	const getStatus = jest.fn();
	const test = jest.fn();
	const getConnections = jest.fn();
	const updateConnection = jest.fn();
	let resolver: ServiceConfigResolver;

	/** Whether the real guard lets a role run an operation */
	function authorize(role: UserRole, operation: AdminOperation): boolean {
		const context = {
			getHandler: () => ServiceConfigResolver.prototype[operation],
			getClass: () => ServiceConfigResolver,
			getType: () => 'graphql',
			getArgs: () => [{}, {}, {req: {user: {role}}}, {}],
		} as unknown as ExecutionContext;
		return new GqlAuthorizationGuard(new Reflector()).canActivate(context);
	}

	beforeEach(() => {
		getStatus.mockReset();
		test.mockReset();
		getConnections.mockReset();
		updateConnection.mockReset();
		resolver = new ServiceConfigResolver(
			{getStatus} as unknown as ServiceConfigService,
			{test} as unknown as ServiceTestService,
			{getConnections, updateConnection} as unknown as ApiServiceConfigService,
		);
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

	it('returns each connection check as a GraphQL model', async () => {
		test.mockResolvedValue([check]);
		const values = {type: 'core', host: 'bitcoind'};
		const result = await resolver.service_connection_test(ServiceKind.bitcoin, values);
		expect(test).toHaveBeenCalledWith(ServiceKind.bitcoin, values);
		expect(result[0]).toBeInstanceOf(OrchardServiceCheck);
		expect({...result[0]}).toEqual(check);
	});

	it('keeps the tested values out of its log line', async () => {
		const debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
		test.mockResolvedValue([]);
		await resolver.service_connection_test(ServiceKind.bitcoin, {password: 'hunter2'});
		expect(debug.mock.calls).toEqual([['MUTATION { service_connection_test }']]);
		debug.mockRestore();
	});

	it('hands an update over and keeps its values out of the log line', async () => {
		const debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
		const values = {type: 'core', password: 'hunter2'};
		await resolver.service_connection_update(ServiceKind.bitcoin, values, true);
		expect(updateConnection).toHaveBeenCalledWith('MUTATION { service_connection_update }', ServiceKind.bitcoin, values, true);
		expect(debug.mock.calls).toEqual([['MUTATION { service_connection_update }']]);
		debug.mockRestore();
	});

	it.each<AdminOperation>(['service_connection_test', 'service_connection_update', 'service_connections'])(
		'lets only an admin run %s',
		(operation) => {
			expect(authorize(UserRole.ADMIN, operation)).toBe(true);
			Object.values(UserRole)
				.filter((role) => role !== UserRole.ADMIN)
				.forEach((role) => expect(() => authorize(role, operation)).toThrow(OrchardApiError));
		},
	);
});

/* Core Dependencies */
import {expect} from '@jest/globals';
import type {CallHandler, ExecutionContext} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
/* Vendor Dependencies */
import {lastValueFrom, of, throwError} from 'rxjs';
/* Application Dependencies */
import {
	EventLogActorType,
	EventLogDetailStatus,
	EventLogEntityType,
	EventLogSection,
	EventLogStatus,
	EventLogType,
} from '#server/modules/event/event.enums';
import type {EventLogService} from '#server/modules/event/event.service';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
/* Local Dependencies */
import {ServiceConfigInterceptor} from './service-config.interceptor.js';
import {OrchardServiceConnection, OrchardServiceConnectionUpdate} from './service-config.model.js';
import {ServiceConfigResolver} from './service-config.resolver.js';

const BULLETS = '\u2022\u2022\u2022\u2022';

describe('ServiceConfigInterceptor', () => {
	const logEvent = jest.fn();
	const args = {service: ServiceKind.bitcoin, values: {host: 'bitcoind', password: 'hunter2'}};
	let interceptor: ServiceConfigInterceptor;

	/** The context of an operation on the real resolver */
	function createContext(
		operation: 'service_connection_update' | 'service_connection_update_enabled' | 'service_connection_test',
	): ExecutionContext {
		return {
			getHandler: () => ServiceConfigResolver.prototype[operation],
			getClass: () => ServiceConfigResolver,
			getType: () => 'graphql',
			getArgs: () => [{}, args, {req: {user: {id: 'user-1'}}}, {}],
		} as unknown as ExecutionContext;
	}

	beforeEach(() => {
		logEvent.mockReset();
		interceptor = new ServiceConfigInterceptor(new Reflector(), {logEvent} as unknown as EventLogService);
	});

	it('logs one entry per update with its changes and none of its hidden values', async () => {
		const changes = [
			{key: 'service.bitcoin.host', old_value: 'old', new_value: 'bitcoind'},
			{key: 'service.bitcoin.password', old_value: null, new_value: BULLETS},
		];
		const next: CallHandler = {handle: () => of(new OrchardServiceConnectionUpdate({updated: true, checks: [], changes}))};
		await lastValueFrom(interceptor.intercept(createContext('service_connection_update'), next));
		expect(logEvent).toHaveBeenCalledTimes(1);
		expect(logEvent).toHaveBeenCalledWith({
			actor_type: EventLogActorType.USER,
			actor_id: 'user-1',
			timestamp: expect.any(Number),
			section: EventLogSection.SETTINGS,
			section_id: null,
			entity_type: EventLogEntityType.SETTING,
			entity_id: ServiceKind.bitcoin,
			type: EventLogType.UPDATE,
			status: EventLogStatus.SUCCESS,
			details: [
				{field: 'service.bitcoin.host', old_value: 'old', new_value: 'bitcoind', status: EventLogDetailStatus.SUCCESS},
				{field: 'service.bitcoin.password', old_value: null, new_value: BULLETS, status: EventLogDetailStatus.SUCCESS},
			],
		});
		expect(JSON.stringify(logEvent.mock.calls)).not.toContain('hunter2');
	});

	it('logs one entry per toggle with the switch it changed', async () => {
		const changes = [{key: 'service.bitcoin.enabled', old_value: 'true', new_value: 'false'}];
		const connection = {service: ServiceKind.bitcoin, source: ServiceSource.orchard, enabled: false, fields: []};
		const next: CallHandler = {handle: () => of(new OrchardServiceConnection(connection, changes))};
		await lastValueFrom(interceptor.intercept(createContext('service_connection_update_enabled'), next));
		expect(logEvent).toHaveBeenCalledTimes(1);
		expect(logEvent).toHaveBeenCalledWith(
			expect.objectContaining({
				entity_id: ServiceKind.bitcoin,
				type: EventLogType.UPDATE,
				details: [{field: 'service.bitcoin.enabled', old_value: 'true', new_value: 'false', status: EventLogDetailStatus.SUCCESS}],
			}),
		);
	});

	it('logs nothing when the update fails', async () => {
		const next: CallHandler = {handle: () => throwError(() => new Error('refused'))};
		await expect(lastValueFrom(interceptor.intercept(createContext('service_connection_update'), next))).rejects.toThrow('refused');
		expect(logEvent).not.toHaveBeenCalled();
	});

	it('leaves an operation without event metadata alone', async () => {
		const next: CallHandler = {handle: () => of([])};
		expect(await lastValueFrom(interceptor.intercept(createContext('service_connection_test'), next))).toEqual([]);
		expect(logEvent).not.toHaveBeenCalled();
	});
});

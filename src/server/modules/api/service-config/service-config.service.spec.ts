/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckOutcome, ServiceCheckTarget} from '#server/modules/service-config/enums/service-test.enums';
import type {ServiceConnectionService} from '#server/modules/service-config/service-connection.service';
import type {ServiceConnection} from '#server/modules/service-config/types/service-connection.types';
import type {ServiceCheckResult} from '#server/modules/service-config/types/service-test.types';
/* Local Dependencies */
import {OrchardServiceCheck, OrchardServiceConnection, OrchardServiceConnectionUpdate} from './service-config.model.js';
import {ApiServiceConfigService} from './service-config.service.js';

describe('ApiServiceConfigService', () => {
	const connection: ServiceConnection = {
		service: ServiceKind.bitcoin,
		source: ServiceSource.orchard,
		enabled: true,
		fields: [{name: 'password', value: '\u2022\u2022\u2022\u2022', hidden: true, variable: null}],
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
	const getConnections = jest.fn();
	const test = jest.fn();
	const update = jest.fn();
	const updateEnabled = jest.fn();
	let service: ApiServiceConfigService;

	beforeEach(() => {
		[getConnections, test, update, updateEnabled].forEach((mock) => mock.mockReset());
		const connection_service = {getConnections, test, update, updateEnabled} as unknown as ServiceConnectionService;
		service = new ApiServiceConfigService(connection_service, new ErrorService());
	});

	it('returns each connection as a GraphQL model', async () => {
		getConnections.mockResolvedValue([connection]);
		const [result] = await service.getConnections('TAG');
		expect(result).toBeInstanceOf(OrchardServiceConnection);
		expect(JSON.parse(JSON.stringify(result))).toEqual(connection);
	});

	it('returns each connection check as a GraphQL model', async () => {
		test.mockResolvedValue([check]);
		const [result] = await service.testConnection('TAG', ServiceKind.bitcoin, {host: 'bitcoind'});
		expect(test).toHaveBeenCalledWith(ServiceKind.bitcoin, {host: 'bitcoind'});
		expect(result).toBeInstanceOf(OrchardServiceCheck);
		expect({...result}).toEqual(check);
	});

	it('returns a toggled connection as a GraphQL model', async () => {
		const changes = [{key: 'service.bitcoin.enabled', old_value: 'false', new_value: 'true'}];
		updateEnabled.mockResolvedValue({connection, changes});
		const result = await service.updateConnectionEnabled('TAG', ServiceKind.bitcoin, true);
		expect(updateEnabled).toHaveBeenCalledWith(ServiceKind.bitcoin, true);
		expect(result).toBeInstanceOf(OrchardServiceConnection);
		expect(JSON.parse(JSON.stringify(result))).toEqual({...connection, changes});
	});

	it('returns an update as a GraphQL model', async () => {
		const changes = [{key: 'service.bitcoin.host', old_value: null, new_value: 'bitcoind'}];
		update.mockResolvedValue({updated: true, checks: [], changes});
		const result = await service.updateConnection('TAG', ServiceKind.bitcoin, {host: 'bitcoind'}, true);
		expect(update).toHaveBeenCalledWith(ServiceKind.bitcoin, {host: 'bitcoind'}, true);
		expect(result).toBeInstanceOf(OrchardServiceConnectionUpdate);
		expect({...result}).toEqual({updated: true, checks: [], changes});
	});

	it('passes the reason of a failure on', async () => {
		const error = {code: OrchardErrorCode.SettingError, details: 'BITCOIN_TYPE sets this connection'};
		[getConnections, test, update, updateEnabled].forEach((mock) => mock.mockRejectedValue(error));
		const expected = expect.objectContaining({extensions: error});
		await expect(service.getConnections('TAG')).rejects.toEqual(expected);
		await expect(service.testConnection('TAG', ServiceKind.bitcoin, {})).rejects.toEqual(expected);
		await expect(service.updateConnectionEnabled('TAG', ServiceKind.bitcoin, true)).rejects.toEqual(expected);
		await expect(service.updateConnection('TAG', ServiceKind.bitcoin, {}, false)).rejects.toEqual(expected);
	});
});

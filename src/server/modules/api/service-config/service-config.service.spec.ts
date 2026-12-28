/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import type {ServiceConnectionService} from '#server/modules/service-config/service-connection.service';
import type {ServiceConnection} from '#server/modules/service-config/types/service-connection.types';
/* Local Dependencies */
import {OrchardServiceConnection, OrchardServiceConnectionUpdate} from './service-config.model.js';
import {ApiServiceConfigService} from './service-config.service.js';

describe('ApiServiceConfigService', () => {
	const connection: ServiceConnection = {
		service: ServiceKind.bitcoin,
		source: ServiceSource.orchard,
		enabled: true,
		fields: [{name: 'password', value: '\u2022\u2022\u2022\u2022', hidden: true, variable: null}],
	};
	const getConnections = jest.fn();
	const update = jest.fn();
	let service: ApiServiceConfigService;

	beforeEach(() => {
		getConnections.mockReset();
		update.mockReset();
		service = new ApiServiceConfigService({getConnections, update} as unknown as ServiceConnectionService, new ErrorService());
	});

	it('returns each connection as a GraphQL model', async () => {
		getConnections.mockResolvedValue([connection]);
		const [result] = await service.getConnections('TAG');
		expect(result).toBeInstanceOf(OrchardServiceConnection);
		expect(JSON.parse(JSON.stringify(result))).toEqual(connection);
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
		getConnections.mockRejectedValue(error);
		update.mockRejectedValue(error);
		const expected = expect.objectContaining({extensions: error});
		await expect(service.getConnections('TAG')).rejects.toEqual(expected);
		await expect(service.updateConnection('TAG', ServiceKind.bitcoin, {}, false)).rejects.toEqual(expected);
	});
});

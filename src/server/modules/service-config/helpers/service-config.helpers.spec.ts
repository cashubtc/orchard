/* Core Dependencies */
import {expect} from '@jest/globals';
/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
/* Local Dependencies */
import {findStrayServiceHosts, normalizeServiceConfig, readServiceValues, resolveServiceSource} from './service-config.helpers.js';

const TYPE_VARIABLES: [ServiceKind, string, string][] = [
	[ServiceKind.bitcoin, 'BITCOIN_TYPE', 'core'],
	[ServiceKind.lightning, 'LIGHTNING_TYPE', 'lnd'],
	[ServiceKind.taproot_assets, 'TAPROOT_ASSETS_TYPE', 'tapd'],
	[ServiceKind.mint, 'MINT_TYPE', 'cdk'],
];

const HOST_VARIABLES: [ServiceKind, string, string][] = [
	[ServiceKind.bitcoin, 'BITCOIN_RPC_HOST', 'BITCOIN_TYPE'],
	[ServiceKind.lightning, 'LIGHTNING_RPC_HOST', 'LIGHTNING_TYPE'],
	[ServiceKind.taproot_assets, 'TAPROOT_ASSETS_RPC_HOST', 'TAPROOT_ASSETS_TYPE'],
	[ServiceKind.mint, 'MINT_RPC_HOST', 'MINT_TYPE'],
];

describe('resolveServiceSource', () => {
	it.each(TYPE_VARIABLES)('%s is owned by env when %s is set', (service, variable, value) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {[variable]: value})).toBe(ServiceSource.environment);
	});

	it.each(TYPE_VARIABLES)('%s has no owner when %s is unset', (service) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {})).toBe(ServiceSource.none);
	});

	it.each(TYPE_VARIABLES)('%s has no owner when %s is empty', (service, variable) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {[variable]: ''})).toBe(ServiceSource.none);
	});

	it('ignores other services and non-type variables', () => {
		const env = {BITCOIN_TYPE: 'core', MINT_DATABASE: '/data/mint.sqlite3', MINT_RPC_CA: '/secrets/ca'};
		expect(resolveServiceSource(SERVICE_DEFINITIONS[ServiceKind.bitcoin], env)).toBe(ServiceSource.environment);
		expect(resolveServiceSource(SERVICE_DEFINITIONS[ServiceKind.mint], env)).toBe(ServiceSource.none);
	});
});

describe('findStrayServiceHosts', () => {
	it.each(HOST_VARIABLES)('flags %s when %s is set without %s', (service, host_variable, type_variable) => {
		expect(findStrayServiceHosts({[host_variable]: 'host'})).toEqual([{service, host_variable, type_variable}]);
	});

	it.each(HOST_VARIABLES)('stays silent for %s when its type is also set', (_service, host_variable, type_variable) => {
		expect(findStrayServiceHosts({[host_variable]: 'host', [type_variable]: 'x'})).toEqual([]);
	});

	it('stays silent for the path variables compose always injects', () => {
		const env = {
			LIGHTNING_MACAROON: '/secrets/lnd.macaroon',
			LIGHTNING_CERT: '/secrets/lnd.cert',
			TAPROOT_ASSETS_MACAROON: '/secrets/tapd.macaroon',
			MINT_DATABASE: '/data/mint.sqlite3',
			MINT_RPC_CA: '/secrets/ca.pem',
			MINT_RPC_CERT: '/secrets/client.pem',
			MINT_RPC_KEY: '/secrets/client.key',
		};
		expect(findStrayServiceHosts(env)).toEqual([]);
	});
});

describe('normalizeServiceConfig', () => {
	it('passes non-mint values through unchanged', () => {
		expect(normalizeServiceConfig(ServiceKind.bitcoin, {type: 'core', host: 'bitcoind'})).toEqual({type: 'core', host: 'bitcoind'});
	});

	it('derives the mint database type and mTLS flag', () => {
		const values = readServiceValues(SERVICE_DEFINITIONS[ServiceKind.mint], {
			MINT_DATABASE: 'postgres://db',
			MINT_RPC_KEY: 'k',
			MINT_RPC_CERT: 'c',
			MINT_RPC_CA: 'a',
		});
		expect(normalizeServiceConfig(ServiceKind.mint, values)).toEqual(
			expect.objectContaining({database_type: 'postgres', rpc_mtls: true}),
		);
	});
});

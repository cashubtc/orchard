/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {config} from './configuration.js';
import type {Config} from './configuration.type.js';

const FULL_ENV: NodeJS.ProcessEnv = {
	SCHEMA_ONLY: 'true',
	BITCOIN_TYPE: 'core',
	BITCOIN_RPC_HOST: 'bitcoind',
	BITCOIN_RPC_PORT: '18443',
	BITCOIN_RPC_USER: 'bitcoin-user',
	BITCOIN_RPC_PASSWORD: 'bitcoin-pass',
	LIGHTNING_TYPE: 'lnd',
	LIGHTNING_RPC_HOST: 'lnd',
	LIGHTNING_RPC_PORT: '10009',
	LIGHTNING_MACAROON: '/secrets/lnd.macaroon',
	LIGHTNING_CERT: '/secrets/lnd.cert',
	LIGHTNING_KEY: '/secrets/lnd.key',
	LIGHTNING_CA: '/secrets/lnd.ca',
	TAPROOT_ASSETS_TYPE: 'tapd',
	TAPROOT_ASSETS_RPC_HOST: 'tapd',
	TAPROOT_ASSETS_RPC_PORT: '10029',
	TAPROOT_ASSETS_MACAROON: '/secrets/tapd.macaroon',
	TAPROOT_ASSETS_CERT: '/secrets/tapd.cert',
	MINT_TYPE: 'cdk',
	MINT_API: 'http://mint:3338',
	MINT_DATABASE: 'postgresql://mint:pass@postgres:5432/mint',
	MINT_DATABASE_CA: '/secrets/pg.ca',
	MINT_DATABASE_CERT: '/secrets/pg.cert',
	MINT_DATABASE_KEY: '/secrets/pg.key',
	MINT_RPC_HOST: 'mint',
	MINT_RPC_PORT: '8086',
	MINT_RPC_KEY: '/secrets/mint.key',
	MINT_RPC_CERT: '/secrets/mint.cert',
	MINT_RPC_CA: '/secrets/mint.ca',
	MINT_METRICS_API: 'http://mint:9000/metrics',
};

/** Same service groups master's hand-written loader produced for FULL_ENV. */
const FULL_SERVICES = {
	bitcoin: {type: 'core', host: 'bitcoind', port: '18443', user: 'bitcoin-user', pass: 'bitcoin-pass'},
	lightning: {
		type: 'lnd',
		host: 'lnd',
		port: '10009',
		macaroon: '/secrets/lnd.macaroon',
		cert: '/secrets/lnd.cert',
		key: '/secrets/lnd.key',
		ca: '/secrets/lnd.ca',
	},
	taproot_assets: {type: 'tapd', host: 'tapd', port: '10029', macaroon: '/secrets/tapd.macaroon', cert: '/secrets/tapd.cert'},
	cashu: {
		type: 'cdk',
		api: 'http://mint:3338',
		database_type: 'postgres',
		database: 'postgresql://mint:pass@postgres:5432/mint',
		database_ca: '/secrets/pg.ca',
		database_cert: '/secrets/pg.cert',
		database_key: '/secrets/pg.key',
		rpc_host: 'mint',
		rpc_port: '8086',
		rpc_mtls: true,
		rpc_key: '/secrets/mint.key',
		rpc_cert: '/secrets/mint.cert',
		rpc_ca: '/secrets/mint.ca',
		metrics_api: 'http://mint:9000/metrics',
	},
};

/** Same service groups master's hand-written loader produced for an env with no services. */
const EMPTY_SERVICES = {
	bitcoin: {type: undefined, host: undefined, port: undefined, user: undefined, pass: undefined},
	lightning: {type: undefined, host: undefined, port: undefined, macaroon: undefined, cert: undefined, key: undefined, ca: undefined},
	taproot_assets: {type: undefined, host: undefined, port: undefined, macaroon: undefined, cert: undefined},
	cashu: {
		type: undefined,
		api: undefined,
		database_type: 'sqlite',
		database: undefined,
		database_ca: undefined,
		database_cert: undefined,
		database_key: undefined,
		rpc_host: undefined,
		rpc_port: undefined,
		rpc_mtls: false,
		rpc_key: undefined,
		rpc_cert: undefined,
		rpc_ca: undefined,
		metrics_api: undefined,
	},
};

/** The service groups of the loaded config */
function loadServiceGroups(): Pick<Config, 'bitcoin' | 'lightning' | 'taproot_assets' | 'cashu'> {
	const {bitcoin, lightning, taproot_assets, cashu} = config();
	return {bitcoin, lightning, taproot_assets, cashu};
}

describe('config (golden)', () => {
	const original_env = process.env;

	afterEach(() => {
		process.env = original_env;
	});

	it('builds the same service groups as before for a full env', () => {
		process.env = {...FULL_ENV};
		expect(loadServiceGroups()).toStrictEqual(FULL_SERVICES);
	});

	it('builds the same service groups as before for an env with no services', () => {
		process.env = {SCHEMA_ONLY: 'true'};
		expect(loadServiceGroups()).toStrictEqual(EMPTY_SERVICES);
	});

	it.each([
		['/data/mint.sqlite3', 'sqlite'],
		['postgres://mint@db/mint', 'postgres'],
		['postgresql://mint@db/mint', 'postgres'],
	])('derives database_type from MINT_DATABASE %s', (database, database_type) => {
		process.env = {SCHEMA_ONLY: 'true', MINT_DATABASE: database};
		expect(config().cashu.database_type).toBe(database_type);
	});

	it.each([
		[{MINT_RPC_MTLS: 'true'}, true],
		[{MINT_RPC_MTLS: 'false', MINT_RPC_KEY: 'k', MINT_RPC_CERT: 'c', MINT_RPC_CA: 'a'}, false],
		[{MINT_RPC_KEY: 'k', MINT_RPC_CERT: 'c', MINT_RPC_CA: 'a'}, true],
		[{MINT_RPC_KEY: 'k', MINT_RPC_CERT: 'c'}, false],
		[{MINT_RPC_MTLS: 'yes', MINT_RPC_KEY: 'k', MINT_RPC_CERT: 'c', MINT_RPC_CA: 'a'}, true],
	])('derives rpc_mtls from %p', (env, rpc_mtls) => {
		process.env = {SCHEMA_ONLY: 'true', ...env};
		expect(config().cashu.rpc_mtls).toBe(rpc_mtls);
	});
});

/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {config} from './configuration.js';

const FULL_ENV: NodeJS.ProcessEnv = {
	SCHEMA_ONLY: 'true',
	NODE_ENV: 'production',
	DOCKER_ENV: 'true',
	npm_package_version: '9.9.9',
	SERVER_HOST: '0.0.0.0',
	SERVER_PORT: '3322',
	BASE_PATH: 'orchard',
	TOR_PROXY_SERVER: 'socks5h://127.0.0.1:9050',
	LOG_LEVEL: 'debug',
	SETUP_KEY: 'setup-key',
	THROTTLE_TTL: '1000',
	THROTTLE_LIMIT: '5',
	SERVER_COMPRESSION: 'true',
	DATABASE_DIR: '/data',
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

/** Same object master's hand-written loader produced for FULL_ENV. */
const FULL_CONFIG = {
	mode: {production: true, dev_auth_bypass: false, schema_only: true, docker: true, version: 'orchard/9.9.9'},
	server: {
		host: '0.0.0.0',
		port: '3322',
		path: 'orchard',
		proxy: 'socks5h://127.0.0.1:9050',
		log: 'debug',
		setup_key: 'setup-key',
		crypto_key: '',
		jwt_secret: expect.any(String),
		ttl: '1000',
		limit: '5',
		compression: true,
	},
	database: {path: '/data/orchard.db', synchronize: false},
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

/** Same object master's hand-written loader produced for an env with no services. */
const EMPTY_CONFIG = {
	mode: {production: false, dev_auth_bypass: false, schema_only: true, docker: false, version: 'orchard/1.0.0'},
	server: {
		host: 'localhost',
		port: '3321',
		path: 'api',
		proxy: undefined,
		log: 'warn',
		setup_key: undefined,
		crypto_key: '',
		jwt_secret: expect.any(String),
		ttl: '60000',
		limit: '20',
		compression: false,
	},
	database: {path: 'data/orchard.db', synchronize: true},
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

describe('config (golden)', () => {
	const original_env = process.env;

	afterEach(() => {
		process.env = original_env;
	});

	it('builds the same object as before for a full env', () => {
		process.env = {...FULL_ENV};
		expect(config()).toStrictEqual(FULL_CONFIG);
	});

	it('builds the same object as before for an env with no services', () => {
		process.env = {SCHEMA_ONLY: 'true'};
		expect(config()).toStrictEqual(EMPTY_CONFIG);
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

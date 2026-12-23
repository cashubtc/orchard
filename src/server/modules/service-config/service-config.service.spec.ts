/* Core Dependencies */
import {expect} from '@jest/globals';
import {Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
/* Vendor Dependencies */
import type {Repository} from 'typeorm';
/* Application Dependencies */
import {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';
import type {MintMetrics} from '#server/modules/cashu/mintmetrics/mintmetrics.entity';
import type {PrometheusService} from '#server/modules/prometheus/prometheus.service';
import {loadServiceGroupsFromEnv, normalizeServiceConfig} from '#server/modules/service-config/helpers/service-config.helpers';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import type {ServiceState} from '#server/modules/service-config/types/service-config.types';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
import type {SettingService} from '#server/modules/setting/setting.service';
/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';

const CREDENTIAL_URL = 'postgre://orchard:hunter2@db/mint';
const BITCOIN_ROWS = {
	'service.bitcoin.enabled': 'true',
	'service.bitcoin.type': 'core',
	'service.bitcoin.host': 'bitcoind',
	'service.bitcoin.port': '8332',
	'service.bitcoin.user': 'orchard',
	'service.bitcoin.password': 'hunter2',
};

describe('ServiceConfigService', () => {
	const original_env = process.env;
	let warn: jest.SpiedFunction<Logger['warn']>;
	let error: jest.SpiedFunction<Logger['error']>;
	let config_service: ConfigService;
	let rows: Record<string, string | null>;
	const readValues = jest.fn();

	/** Build the service the way boot does: config groups and sources from the same env. */
	function createService(env: NodeJS.ProcessEnv, mode: Record<string, boolean> = {}): ServiceConfigService {
		process.env = env;
		config_service = new ConfigService({...loadServiceGroupsFromEnv(env), mode});
		const mint_metrics_service = new MintMetricsService(
			{} as Repository<MintMetrics>,
			{} as PrometheusService,
			config_service,
			new ServiceLifecycleService(),
		);
		return new ServiceConfigService(config_service, mint_metrics_service, {readValues} as unknown as SettingService);
	}

	/** Build the service and apply every service, as the module's provider does at boot. */
	async function createAppliedService(env: NodeJS.ProcessEnv): Promise<ServiceConfigService> {
		const service = createService(env);
		for (const kind of Object.values(ServiceKind)) await service.apply(kind);
		return service;
	}

	beforeEach(() => {
		rows = {};
		readValues.mockReset();
		readValues.mockImplementation(async (keys: string[]) =>
			Object.fromEntries(keys.map((key) => [key, rows[key] === undefined ? '' : rows[key]])),
		);
		warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
		error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		process.env = original_env;
		warn.mockRestore();
		error.mockRestore();
	});

	it('reports env-owned services as enabled with their type', async () => {
		const service = await createAppliedService({BITCOIN_TYPE: 'core', LIGHTNING_TYPE: 'cln'});
		const status = service.getStatus();
		expect(status.find((state) => state.service === ServiceKind.bitcoin)).toEqual({
			service: ServiceKind.bitcoin,
			enabled: true,
			type: 'core',
			source: ServiceSource.environment,
			database_type: null,
			metrics: null,
			error: null,
		});
		expect(service.getSource(ServiceKind.lightning)).toBe(ServiceSource.environment);
	});

	it('reports services without a type as off with no owner', async () => {
		const status = (await createAppliedService({})).getStatus();
		expect(status.map((state) => state.service)).toEqual([
			ServiceKind.bitcoin,
			ServiceKind.lightning,
			ServiceKind.taproot_assets,
			ServiceKind.mint,
		]);
		status.forEach((state) => {
			expect(state.enabled).toBe(false);
			expect(state.type).toBeNull();
			expect(state.source).toBe(ServiceSource.none);
		});
	});

	it('adds the mint database type and metrics flag', async () => {
		const env = {MINT_TYPE: 'cdk', MINT_DATABASE: 'postgres://db', MINT_METRICS_API: 'http://mint:9000'};
		const mint = (await createAppliedService(env)).getStatus().find((state) => state.service === ServiceKind.mint);
		expect(mint).toEqual(expect.objectContaining({enabled: true, type: 'cdk', database_type: 'postgres', metrics: true}));
	});

	it('reports metrics off for a nutshell mint', async () => {
		const env = {MINT_TYPE: 'nutshell', MINT_DATABASE: 'postgresql://db', MINT_METRICS_API: 'http://mint:9000'};
		const mint = (await createAppliedService(env)).getStatus().find((state) => state.service === ServiceKind.mint);
		expect(mint).toEqual(expect.objectContaining({enabled: true, type: 'nutshell', metrics: false}));
	});

	it('carries no connection values', async () => {
		const env = {BITCOIN_TYPE: 'core', BITCOIN_RPC_HOST: 'secret-host', BITCOIN_RPC_PASSWORD: 'secret-pass'};
		expect(JSON.stringify((await createAppliedService(env)).getStatus())).not.toContain('secret');
	});

	it('warns once per RPC host set without its type', () => {
		createService({MINT_RPC_HOST: 'mint', LIGHTNING_RPC_HOST: 'lnd', LIGHTNING_TYPE: 'lnd'});
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('MINT_RPC_HOST is set without MINT_TYPE'));
	});

	it('stays silent when no RPC host is stray', () => {
		createService({MINT_DATABASE: '/data/mint.sqlite3', LIGHTNING_MACAROON: '/secrets/lnd.macaroon'});
		expect(warn).not.toHaveBeenCalled();
	});

	describe('apply', () => {
		let temp_dir: string;

		beforeEach(() => {
			temp_dir = mkdtempSync(join(tmpdir(), 'orchard-service-config-'));
		});

		afterEach(() => {
			rmSync(temp_dir, {recursive: true, force: true});
		});

		it('writes a valid group readable through the real ConfigService without touching process.env', async () => {
			const service = createService({BITCOIN_TYPE: 'core', BITCOIN_RPC_HOST: 'bitcoind'});
			const env_keys = Object.keys(process.env);
			await service.apply(ServiceKind.bitcoin);
			expect(config_service.get('bitcoin.type')).toBe('core');
			expect(config_service.get('bitcoin.host')).toBe('bitcoind');
			expect(Object.keys(process.env)).toEqual(env_keys);
		});

		it('holds off an invalid service with a blank group, logs once and never exits', async () => {
			const exit = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
			const service = createService({BITCOIN_TYPE: 'knots', BITCOIN_RPC_HOST: 'bitcoind', LIGHTNING_TYPE: 'lnd'});
			const env_keys = Object.keys(process.env);
			await service.apply(ServiceKind.bitcoin);
			await service.apply(ServiceKind.lightning);
			expect(config_service.get('bitcoin')).toEqual(normalizeServiceConfig(ServiceKind.bitcoin, {}));
			expect(config_service.get('lightning.type')).toBe('lnd');
			expect(Object.keys(process.env)).toEqual(env_keys);
			expect(error).toHaveBeenCalledTimes(1);
			expect(error).toHaveBeenCalledWith('Invalid BITCOIN_TYPE: knots');
			expect(exit).not.toHaveBeenCalled();
			exit.mockRestore();
		});

		it('reports a held-off service as off, env-owned and with its error', async () => {
			const service = createService({MINT_TYPE: 'cdk'});
			await service.apply(ServiceKind.mint);
			const mint = service.getStatus().find((state) => state.service === ServiceKind.mint);
			expect(mint).toEqual(
				expect.objectContaining({
					enabled: false,
					type: null,
					source: ServiceSource.environment,
					error: 'MINT_DATABASE not configured',
				}),
			);
		});

		it('clears a recorded error once the group becomes valid', async () => {
			const database = join(temp_dir, 'mint.sqlite3');
			const service = createService({MINT_TYPE: 'cdk', MINT_DATABASE: database});
			await service.apply(ServiceKind.mint);
			expect(service.getStatus().find((state) => state.service === ServiceKind.mint)?.error).toBe('MINT_DATABASE file not found.');
			writeFileSync(database, '');
			await service.apply(ServiceKind.mint);
			expect(service.getStatus().find((state) => state.service === ServiceKind.mint)).toEqual(
				expect.objectContaining({enabled: true, type: 'cdk', error: null}),
			);
		});

		it('clears a recorded error once the service is unowned', async () => {
			const service = createService({TAPROOT_ASSETS_TYPE: 'litd'});
			await service.apply(ServiceKind.taproot_assets);
			expect(service.getStatus().find((state) => state.service === ServiceKind.taproot_assets)?.error).toBe(
				'Invalid TAPROOT_ASSETS_TYPE: litd',
			);
			delete process.env.TAPROOT_ASSETS_TYPE;
			await service.apply(ServiceKind.taproot_assets);
			expect(service.getStatus().find((state) => state.service === ServiceKind.taproot_assets)).toEqual(
				expect.objectContaining({enabled: false, source: ServiceSource.none, error: null}),
			);
		});

		it.each([
			[{MINT_DATABASE: 'postgre://orchard:hunter2@dbhost/dbname'}, 'Unknown MINT_DATABASE scheme — use postgres:// or postgresql://'],
			[{MINT_DATABASE: 'postgres:/orchard:hunter2@dbhost/dbname'}, 'Unknown MINT_DATABASE scheme — use postgres:// or postgresql://'],
			[{MINT_DATABASE: 'postgresql//orchard:hunter2@dbhost/dbname'}, 'MINT_DATABASE file not found.'],
			[{MINT_DATABASE: 'postgresql//dbhost/dbname?password=hunter2'}, 'MINT_DATABASE file not found.'],
			[{MINT_DATABASE: 'host=dbhost user=orchard password=hunter2 dbname=mint'}, 'MINT_DATABASE file not found.'],
			[{MINT_DATABASE: '/nope/orchard.sqlite3'}, 'MINT_DATABASE file not found.'],
			[{MINT_TYPE: CREDENTIAL_URL}, 'Invalid MINT_TYPE: postgre://[redacted]@db/mint'],
		])('keeps the database and URL credentials out of the held-off error for %p', async (env, problem) => {
			const others = (['log', 'debug', 'verbose'] as const).map((level) =>
				jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
			);
			const service = createService({MINT_TYPE: 'cdk', MINT_API: CREDENTIAL_URL, MINT_RPC_HOST: CREDENTIAL_URL, ...env});
			await service.apply(ServiceKind.mint);
			const status = service.getStatus();
			const output = JSON.stringify([status, ...[warn, error, ...others].map((log) => log.mock.calls)]);
			expect(status.find((state) => state.service === ServiceKind.mint)?.error).toBe(problem);
			expect(error.mock.calls).toEqual([[problem]]);
			['orchard', 'hunter2', 'dbhost', 'dbname', 'nope', 'password'].forEach((part) => expect(output).not.toContain(part));
			others.forEach((log) => log.mockRestore());
		});

		it('stays quiet under SCHEMA_ONLY', async () => {
			const service = createService({LIGHTNING_TYPE: 'eclair'}, {schema_only: true});
			await service.apply(ServiceKind.lightning);
			expect(error).not.toHaveBeenCalled();
		});

		it('reads nothing from storage under SCHEMA_ONLY', async () => {
			rows = BITCOIN_ROWS;
			const service = createService({}, {schema_only: true});
			await service.apply(ServiceKind.bitcoin);
			expect(readValues).not.toHaveBeenCalled();
			expect(service.getSource(ServiceKind.bitcoin)).toBe(ServiceSource.none);
		});
	});

	describe('stored connection', () => {
		/** The state of one service after applying it */
		async function applyStored(kind: ServiceKind, env: NodeJS.ProcessEnv = {}, mode?: Record<string, boolean>): Promise<ServiceState> {
			const service = createService(env, mode);
			await service.apply(kind);
			return service.getStatus().find((state) => state.service === kind);
		}

		it('runs an Orchard-owned service on its stored values, kept out of process.env and the logs', async () => {
			const others = (['log', 'debug'] as const).map((level) =>
				jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
			);
			rows = BITCOIN_ROWS;
			const state = await applyStored(ServiceKind.bitcoin);
			expect(state).toEqual(expect.objectContaining({enabled: true, type: 'core', source: ServiceSource.orchard, error: null}));
			expect(config_service.get('bitcoin')).toEqual({type: 'core', host: 'bitcoind', port: '8332', user: 'orchard', pass: 'hunter2'});
			expect(process.env).toEqual({});
			[warn, error, ...others].forEach((log) => expect(log).not.toHaveBeenCalled());
			others.forEach((log) => log.mockRestore());
		});

		it('leaves everything to env once its type is set, without reading or blending the stored copy', async () => {
			rows = BITCOIN_ROWS;
			const state = await applyStored(ServiceKind.bitcoin, {BITCOIN_TYPE: 'core', BITCOIN_RPC_HOST: 'from-env'});
			expect(state.source).toBe(ServiceSource.environment);
			expect(readValues).not.toHaveBeenCalled();
			expect(config_service.get('bitcoin')).toEqual({type: 'core', host: 'from-env'});
		});

		it('never fills a stored connection in from env', async () => {
			rows = {...BITCOIN_ROWS, 'service.bitcoin.host': ''};
			await applyStored(ServiceKind.bitcoin, {BITCOIN_RPC_HOST: 'from-env'});
			expect(config_service.get('bitcoin.host')).toBeUndefined();
		});

		it.each(['false', ''])('stays off without an error when its switch is %p', async (enabled) => {
			rows = {...BITCOIN_ROWS, 'service.bitcoin.enabled': enabled, 'service.bitcoin.password': null};
			const state = await applyStored(ServiceKind.bitcoin);
			expect(state).toEqual(expect.objectContaining({enabled: false, type: null, source: ServiceSource.orchard, error: null}));
			expect(config_service.get('bitcoin')).toEqual({});
		});

		it.each([
			[{'service.mint.type': 'knots'}, 'Invalid Service type: knots'],
			[{'service.mint.database': ''}, 'Database not configured'],
			[{'service.mint.database': '/nope/orchard.sqlite3'}, 'Database file not found.'],
			[{'service.mint.database_key': null}, 'Stored Database client key cannot be decrypted — enter it again'],
		])('holds it off naming the field, not a variable, for %p', async (changed, problem) => {
			rows = {'service.mint.enabled': 'true', 'service.mint.type': 'cdk', 'service.mint.database': 'postgres://db', ...changed};
			const state = await applyStored(ServiceKind.mint, {}, {docker: true});
			expect(state).toEqual(expect.objectContaining({enabled: false, source: ServiceSource.orchard, error: problem}));
			expect(config_service.get('cashu')).toEqual(normalizeServiceConfig(ServiceKind.mint, {}));
			expect(error.mock.calls).toEqual([[`mint: ${problem}`]]);
		});

		it('holds the service off when storage cannot be read, and nothing else', async () => {
			readValues.mockRejectedValue(Object.assign(new Error('malformed'), {code: 'SQLITE_CORRUPT'}));
			const problem = 'Stored bitcoin connection unavailable (SQLITE_CORRUPT) — check orchard.db';
			const service = createService({LIGHTNING_TYPE: 'lnd'});
			await service.apply(ServiceKind.bitcoin);
			await service.apply(ServiceKind.lightning);
			const [bitcoin, lightning] = service.getStatus();
			expect(bitcoin).toEqual(expect.objectContaining({enabled: false, error: problem}));
			expect(lightning).toEqual(expect.objectContaining({enabled: true, error: null}));
			expect(error.mock.calls).toEqual([[`bitcoin: ${problem}`]]);
		});
	});
});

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
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';

describe('ServiceConfigService', () => {
	const original_env = process.env;
	let warn: jest.SpiedFunction<Logger['warn']>;
	let error: jest.SpiedFunction<Logger['error']>;
	let config_service: ConfigService;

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
		return new ServiceConfigService(config_service, mint_metrics_service);
	}

	/** Build the service and apply every service, as the module's provider does at boot. */
	async function createAppliedService(env: NodeJS.ProcessEnv): Promise<ServiceConfigService> {
		const service = createService(env);
		for (const kind of Object.values(ServiceKind)) await service.apply(kind);
		return service;
	}

	beforeEach(() => {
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
			expect(service.getStatus().find((state) => state.service === ServiceKind.mint)?.error).toBe(
				`MINT_DATABASE file not found at "${database}".`,
			);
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

		it('stays quiet under SCHEMA_ONLY', async () => {
			const service = createService({LIGHTNING_TYPE: 'eclair'}, {schema_only: true});
			await service.apply(ServiceKind.lightning);
			expect(error).not.toHaveBeenCalled();
		});
	});
});

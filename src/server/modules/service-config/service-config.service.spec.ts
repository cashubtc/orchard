/* Core Dependencies */
import {expect} from '@jest/globals';
import {Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import type {Repository} from 'typeorm';
/* Application Dependencies */
import {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';
import type {MintMetrics} from '#server/modules/cashu/mintmetrics/mintmetrics.entity';
import type {PrometheusService} from '#server/modules/prometheus/prometheus.service';
import {loadServiceGroupsFromEnv} from '#server/modules/service-config/helpers/service-config.helpers';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';

describe('ServiceConfigService', () => {
	const original_env = process.env;
	let warn: jest.SpiedFunction<Logger['warn']>;

	/** Build the service the way boot does: config groups and sources from the same env. */
	function createService(env: NodeJS.ProcessEnv): ServiceConfigService {
		process.env = env;
		const config_service = new ConfigService(loadServiceGroupsFromEnv(env));
		const mint_metrics_service = new MintMetricsService(
			{} as Repository<MintMetrics>,
			{} as PrometheusService,
			config_service,
			new ServiceLifecycleService(),
		);
		return new ServiceConfigService(config_service, mint_metrics_service);
	}

	beforeEach(() => {
		warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		process.env = original_env;
		warn.mockRestore();
	});

	it('reports env-owned services as enabled with their type', () => {
		const service = createService({BITCOIN_TYPE: 'core', LIGHTNING_TYPE: 'cln'});
		const status = service.getStatus();
		expect(status.find((state) => state.service === ServiceKind.bitcoin)).toEqual({
			service: ServiceKind.bitcoin,
			enabled: true,
			type: 'core',
			source: ServiceSource.environment,
			database_type: null,
			metrics: null,
		});
		expect(service.getSource(ServiceKind.lightning)).toBe(ServiceSource.environment);
	});

	it('reports services without a type as off with no owner', () => {
		const status = createService({}).getStatus();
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

	it('adds the mint database type and metrics flag', () => {
		const env = {MINT_TYPE: 'cdk', MINT_DATABASE: 'postgres://db', MINT_METRICS_API: 'http://mint:9000'};
		const mint = createService(env)
			.getStatus()
			.find((state) => state.service === ServiceKind.mint);
		expect(mint).toEqual(expect.objectContaining({enabled: true, type: 'cdk', database_type: 'postgres', metrics: true}));
	});

	it('reports metrics off for a nutshell mint', () => {
		const env = {MINT_TYPE: 'nutshell', MINT_DATABASE: '/data/mint.sqlite3', MINT_METRICS_API: 'http://mint:9000'};
		const mint = createService(env)
			.getStatus()
			.find((state) => state.service === ServiceKind.mint);
		expect(mint).toEqual(expect.objectContaining({database_type: 'sqlite', metrics: false}));
	});

	it('carries no connection values', () => {
		const env = {BITCOIN_TYPE: 'core', BITCOIN_RPC_HOST: 'secret-host', BITCOIN_RPC_PASSWORD: 'secret-pass'};
		expect(JSON.stringify(createService(env).getStatus())).not.toContain('secret');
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
});

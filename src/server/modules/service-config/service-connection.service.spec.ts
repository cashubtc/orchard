/* Core Dependencies */
import {expect} from '@jest/globals';
import {Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import {DataSource} from 'typeorm';
/* Application Dependencies */
import type {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';
import {CredentialService} from '#server/modules/credential/credential.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import type {FetchService} from '#server/modules/fetch/fetch.service';
import type {PrometheusService} from '#server/modules/prometheus/prometheus.service';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
import {Setting} from '#server/modules/setting/setting.entity';
import {SettingService} from '#server/modules/setting/setting.service';
/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckOutcome} from '#server/modules/service-config/enums/service-test.enums';
import {loadServiceGroupsFromEnv} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceConnection} from '#server/modules/service-config/types/service-connection.types';
import type {ServiceInputValues} from '#server/modules/service-config/types/service-test.types';
/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';
import {ServiceConnectionService} from './service-connection.service.js';
import {ServiceTestService} from './service-test.service.js';

const BULLETS = '\u2022\u2022\u2022\u2022';
const PASSWORD = 'hunter2hunter2';
const MACAROON = '0201036c6e6402f801030a10';
const DATABASE = `postgres://orchard:${PASSWORD}@db/mint`;
const BITCOIN: ServiceInputValues = {type: 'core', host: 'bitcoind', port: '8332', user: 'orchard', password: PASSWORD};
const BITCOIN_GROUP = {type: 'core', host: 'bitcoind', port: '8332', user: 'orchard', pass: PASSWORD};

describe('ServiceConnectionService', () => {
	const original_env = process.env;
	let data_source: DataSource;
	let config_service: ConfigService;
	let setting_service: SettingService;
	let service_config_service: ServiceConfigService;
	let service_test_service: ServiceTestService;
	let lifecycle_service: ServiceLifecycleService;
	let service: ServiceConnectionService;
	let test: jest.SpiedFunction<ServiceTestService['test']>;
	let logs: jest.SpiedFunction<any>[];

	/** Boot on the database as it stands, the way the module does */
	async function boot(env: NodeJS.ProcessEnv = {}): Promise<void> {
		process.env = env;
		config_service = new ConfigService({server: {crypto_key: 'ab'.repeat(32)}, mode: {}, ...loadServiceGroupsFromEnv(env)});
		setting_service = new SettingService(data_source.getRepository(Setting), config_service);
		const mint_metrics_service = {isEnabled: () => false} as unknown as MintMetricsService;
		service_config_service = new ServiceConfigService(config_service, mint_metrics_service, setting_service);
		service_test_service = new ServiceTestService(
			config_service,
			new CredentialService(),
			{} as FetchService,
			{} as PrometheusService,
			service_config_service,
		);
		test = jest.spyOn(service_test_service, 'test');
		lifecycle_service = new ServiceLifecycleService();
		service = new ServiceConnectionService(setting_service, service_config_service, service_test_service, lifecycle_service);
		for (const kind of Object.values(ServiceKind)) await service_config_service.apply(kind);
	}

	/** The connection tests end with these outcomes */
	function answerChecks(...outcomes: ServiceCheckOutcome[]): void {
		test.mockResolvedValue(outcomes.map((outcome) => ({outcome}) as any));
	}

	/** Stored service rows by key, as the database has them */
	async function getRows(): Promise<Record<string, string>> {
		const settings = await data_source.getRepository(Setting).find();
		return Object.fromEntries(settings.map((setting) => [setting.key, setting.value]));
	}

	/** One service's connection, its fields as value by name */
	async function getConnection(kind: ServiceKind): Promise<Omit<ServiceConnection, 'fields'> & {values: Record<string, string | null>}> {
		const {fields, ...connection} = (await service.getConnections()).find((candidate) => candidate.service === kind);
		return {...connection, values: Object.fromEntries(fields.map((field) => [field.name, field.value]))};
	}

	beforeEach(async () => {
		logs = (['log', 'warn', 'error', 'debug'] as const).map((level) =>
			jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
		);
		data_source = new DataSource({type: 'better-sqlite3', database: ':memory:', entities: [Setting], synchronize: true});
		await data_source.initialize();
		await boot();
	});

	afterEach(async () => {
		await data_source.destroy();
		process.env = original_env;
		logs.forEach((log) => log.mockRestore());
	});

	describe('getConnections', () => {
		it('has every service unset and off when nothing is configured', async () => {
			const connections = await service.getConnections();
			expect(connections.map((connection) => connection.service)).toEqual(Object.values(ServiceKind));
			connections.forEach((connection) => {
				expect(connection).toEqual(expect.objectContaining({source: ServiceSource.none, enabled: false}));
				connection.fields.forEach((field) => expect(field).toEqual({name: field.name, value: null, hidden: false, variable: null}));
			});
		});

		it('shows a stored connection with its hidden values masked and no variables', async () => {
			answerChecks(ServiceCheckOutcome.connected);
			await service.update(ServiceKind.taproot_assets, {type: 'tapd', host: 'tapd', macaroon: MACAROON, cert: '/certs/tapd'}, false);
			const connection = (await service.getConnections()).find(({service: kind}) => kind === ServiceKind.taproot_assets);
			expect(connection).toEqual({
				service: ServiceKind.taproot_assets,
				source: ServiceSource.orchard,
				enabled: true,
				fields: [
					{name: 'type', value: 'tapd', hidden: false, variable: null},
					{name: 'host', value: 'tapd', hidden: false, variable: null},
					{name: 'port', value: null, hidden: false, variable: null},
					{name: 'macaroon', value: BULLETS, hidden: true, variable: null},
					{name: 'cert', value: '/certs/tapd', hidden: false, variable: null},
				],
			});
		});

		it('shows a held-off env connection under the same rule, with the variable of each field', async () => {
			await boot({LIGHTNING_TYPE: 'eclair', LIGHTNING_MACAROON: MACAROON, LIGHTNING_CERT: '/certs/lnd'});
			const connection = (await service.getConnections()).find(({service: kind}) => kind === ServiceKind.lightning);
			expect(connection).toEqual(expect.objectContaining({source: ServiceSource.environment, enabled: true}));
			expect(connection.fields).toEqual(
				expect.arrayContaining([
					{name: 'type', value: 'eclair', hidden: false, variable: 'LIGHTNING_TYPE'},
					{name: 'host', value: null, hidden: false, variable: 'LIGHTNING_RPC_HOST'},
					{name: 'macaroon', value: BULLETS, hidden: true, variable: 'LIGHTNING_MACAROON'},
					{name: 'cert', value: '/certs/lnd', hidden: false, variable: 'LIGHTNING_CERT'},
				]),
			);
		});

		it('ignores the stored copy once env owns the service', async () => {
			answerChecks(ServiceCheckOutcome.connected);
			await service.update(ServiceKind.bitcoin, BITCOIN, false);
			await boot({BITCOIN_TYPE: 'core', BITCOIN_RPC_HOST: 'from-env'});
			const {source, values} = await getConnection(ServiceKind.bitcoin);
			expect(source).toBe(ServiceSource.environment);
			expect(values).toEqual({type: 'core', host: 'from-env', port: null, user: null, password: null});
		});
	});

	describe('update', () => {
		it('stores, encrypts what is hidden, turns the service on and applies it between stop and start', async () => {
			const steps: string[] = [];
			const record = (step: string) => (): void => void steps.push(`${step} ${config_service.get('bitcoin.host')}`);
			lifecycle_service.register(ServiceKind.bitcoin, {name: 'probe', order: 0, stop: record('stop'), start: record('start')});
			answerChecks(ServiceCheckOutcome.connected);
			const result = await service.update(ServiceKind.bitcoin, BITCOIN, false);
			const {['service.bitcoin.password']: password, ...rows} = await getRows();
			expect(result).toEqual(expect.objectContaining({updated: true, checks: [{outcome: ServiceCheckOutcome.connected}]}));
			expect(test).toHaveBeenCalledWith(ServiceKind.bitcoin, BITCOIN);
			expect(password).toMatch(/^enc:/);
			expect(rows).toEqual({
				'service.bitcoin.enabled': 'true',
				'service.bitcoin.type': 'core',
				'service.bitcoin.host': 'bitcoind',
				'service.bitcoin.port': '8332',
				'service.bitcoin.user': 'orchard',
			});
			expect(steps).toEqual(['stop undefined', 'start bitcoind']);
			expect(config_service.get('bitcoin')).toEqual(BITCOIN_GROUP);
			expect(service_config_service.getSource(ServiceKind.bitcoin)).toBe(ServiceSource.orchard);
		});

		it('comes back from storage at the next boot', async () => {
			answerChecks(ServiceCheckOutcome.connected);
			await service.update(ServiceKind.bitcoin, BITCOIN, false);
			await boot();
			expect(config_service.get('bitcoin')).toEqual(BITCOIN_GROUP);
			expect(process.env).toEqual({});
		});

		it.each([
			[[ServiceCheckOutcome.invalid], false, false],
			[[ServiceCheckOutcome.invalid, ServiceCheckOutcome.failed], true, false],
			[[ServiceCheckOutcome.connected, ServiceCheckOutcome.failed], false, false],
			[[ServiceCheckOutcome.connected, ServiceCheckOutcome.failed], true, true],
		])('with checks %p and allow_unreachable %p updates: %p', async (outcomes, allow_unreachable, updated) => {
			const restart = jest.spyOn(lifecycle_service, 'restart');
			answerChecks(...outcomes);
			const result = await service.update(ServiceKind.bitcoin, BITCOIN, allow_unreachable);
			expect(result.updated).toBe(updated);
			expect(result.checks).toHaveLength(outcomes.length);
			expect(result.changes.length > 0).toBe(updated);
			expect(Object.keys(await getRows()).length > 0).toBe(updated);
			expect(restart).toHaveBeenCalledTimes(updated ? 1 : 0);
		});

		it.each([
			[{type: 'cdk', api: 'https://mint.example'}, 'database'],
			[{type: 'cdk', database: '/nope/mint.sqlite3'}, 'api'],
		])('requires both the database and the public URL of a mint: %p', async (values, missing) => {
			const {updated, checks} = await service.update(ServiceKind.mint, values, true);
			expect(updated).toBe(false);
			expect(checks.find((check) => check.target === missing)).toEqual(
				expect.objectContaining({outcome: ServiceCheckOutcome.invalid, diagnostic: expect.stringMatching(/is required$/)}),
			);
			expect(await getRows()).toEqual({});
		});

		it('takes a mint without a metrics URL', async () => {
			answerChecks(ServiceCheckOutcome.connected);
			const values = {type: 'cdk', host: 'mint', port: '8086', mtls: false, api: 'https://mint.example', database: DATABASE};
			expect((await service.update(ServiceKind.mint, values, false)).updated).toBe(true);
			expect(await getRows()).toEqual(expect.objectContaining({'service.mint.mtls': 'false', 'service.mint.metrics': ''}));
			expect(config_service.get('cashu')).toEqual(
				expect.objectContaining({database: DATABASE, database_type: 'postgres', rpc_mtls: false, metrics_api: undefined}),
			);
		});

		it('refuses a service env owns, naming the variable, before testing it', async () => {
			await boot({BITCOIN_TYPE: 'core'});
			await expect(service.update(ServiceKind.bitcoin, BITCOIN, true)).rejects.toEqual({
				code: OrchardErrorCode.SettingError,
				details: 'BITCOIN_TYPE sets this connection — remove it and restart Orchard',
			});
			expect(test).not.toHaveBeenCalled();
			expect(await getRows()).toEqual({});
		});

		it('leaves the running service alone when the rows cannot be written', async () => {
			const restart = jest.spyOn(lifecycle_service, 'restart');
			jest.spyOn(setting_service, 'writeValues').mockRejectedValue(Object.assign(new Error('full'), {code: 'SQLITE_FULL'}));
			answerChecks(ServiceCheckOutcome.connected);
			await expect(service.update(ServiceKind.bitcoin, BITCOIN, false)).rejects.toEqual(
				expect.objectContaining({details: 'Stored bitcoin connection unavailable (SQLITE_FULL) — check orchard.db'}),
			);
			expect(restart).not.toHaveBeenCalled();
		});

		it('fills nothing in from storage and keeps a service that was turned off that way', async () => {
			answerChecks(ServiceCheckOutcome.connected);
			await service.update(ServiceKind.bitcoin, BITCOIN, false);
			await setting_service.writeValues([{key: 'service.bitcoin.enabled', value: 'false', sensitive: false}]);
			await service.update(ServiceKind.bitcoin, {type: 'core', host: 'other'}, false);
			const {source, enabled, values} = await getConnection(ServiceKind.bitcoin);
			expect({source, enabled}).toEqual({source: ServiceSource.orchard, enabled: false});
			expect(values).toEqual({type: 'core', host: 'other', port: null, user: null, password: null});
			expect(config_service.get('bitcoin')).toEqual({});
		});

		it('lists only what changed, hidden values masked', async () => {
			answerChecks(ServiceCheckOutcome.connected);
			const first = await service.update(ServiceKind.bitcoin, BITCOIN, false);
			const second = await service.update(ServiceKind.bitcoin, {...BITCOIN, user: null, password: 'other-password'}, false);
			expect(first.changes).toEqual([
				{key: 'service.bitcoin.type', old_value: null, new_value: 'core'},
				{key: 'service.bitcoin.host', old_value: null, new_value: 'bitcoind'},
				{key: 'service.bitcoin.port', old_value: null, new_value: '8332'},
				{key: 'service.bitcoin.user', old_value: null, new_value: 'orchard'},
				{key: 'service.bitcoin.password', old_value: null, new_value: BULLETS},
				{key: 'service.bitcoin.enabled', old_value: null, new_value: 'true'},
			]);
			expect(second.changes).toEqual([
				{key: 'service.bitcoin.user', old_value: 'orchard', new_value: null},
				{key: 'service.bitcoin.password', old_value: BULLETS, new_value: BULLETS},
			]);
		});

		it('logs no value', async () => {
			answerChecks(ServiceCheckOutcome.failed);
			await service.update(ServiceKind.bitcoin, BITCOIN, true);
			const output = JSON.stringify(logs.map((log) => log.mock.calls));
			expect(output).toContain('service.bitcoin.password');
			[PASSWORD, 'bitcoind', 'enc:'].forEach((value) => expect(output).not.toContain(value));
		});

		it('runs one update at a time, a failed one included', async () => {
			const steps: string[] = [];
			test.mockImplementation(async (_kind, values) => {
				steps.push(`test ${values.host}`);
				await new Promise((resolve) => setTimeout(resolve, 5));
				if (values.host === 'first') throw new Error('first failed');
				return [{outcome: ServiceCheckOutcome.connected} as any];
			});
			jest.spyOn(lifecycle_service, 'restart').mockImplementation(async (kind) => void steps.push(`restart ${kind}`));
			const updates = ['first', 'second', 'third'].map((host) => service.update(ServiceKind.bitcoin, {...BITCOIN, host}, false));
			const results = await Promise.allSettled(updates);
			expect(results.map((result) => result.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
			expect(steps).toEqual(['test first', 'test second', 'restart bitcoin', 'test third', 'restart bitcoin']);
		});
	});
});

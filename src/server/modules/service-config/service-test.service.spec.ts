/* Core Dependencies */
import {expect} from '@jest/globals';
import {Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
/* Application Dependencies */
import {CredentialService} from '#server/modules/credential/credential.service';
import type {FetchService} from '#server/modules/fetch/fetch.service';
import {PrometheusService} from '#server/modules/prometheus/prometheus.service';
/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {normalizeServiceConfig} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceCheckResult, ServiceInputValues} from '#server/modules/service-config/types/service-test.types';
/* Local Dependencies */
import type {ServiceTestService as ServiceTestServiceType} from './service-test.service.js';

// Channels, clients and databases are replaced so nothing is contacted
jest.unstable_mockModule('#server/modules/grpc/factories/grpcchannel.factory', () => ({
	createGrpcMacaroonChannel: jest.fn(),
	createGrpcMtlsChannel: jest.fn(),
	createGrpcInsecureChannel: jest.fn(),
	createGrpcThrowawayChannel: jest.fn((channel) => channel),
}));
jest.unstable_mockModule('#server/modules/grpc/factories/grpcclient.factory', () => ({createGrpcClient: jest.fn()}));
jest.unstable_mockModule('pg', () => {
	const mock = {Client: jest.fn()};
	return {...mock, default: mock};
});
jest.unstable_mockModule('better-sqlite3', () => ({default: jest.fn()}));

const {createGrpcMacaroonChannel, createGrpcMtlsChannel, createGrpcInsecureChannel, createGrpcThrowawayChannel} =
	(await import('#server/modules/grpc/factories/grpcchannel.factory')) as any;
const {createGrpcClient} = (await import('#server/modules/grpc/factories/grpcclient.factory')) as any;
const {Client} = (await import('pg')) as any;
const BetterSqlite3 = ((await import('better-sqlite3')) as any).default;
const {ServiceTestService} = await import('./service-test.service.js');

const CERTIFICATE = '-----BEGIN CERTIFICATE-----\nCERTBODY\n-----END CERTIFICATE-----';
const PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\nKEYBODY\n-----END PRIVATE KEY-----';
const MACAROON = '0201036c6e6402f801030a10';
const PASSWORD = 'hunter2hunter2';
const BASIC_TOKEN = Buffer.from(`orchard:${PASSWORD}`).toString('base64');
const NOBODY = {name: null, version: null, network: null, block_height: null};

const CONFIGURED_BITCOIN = {type: 'core', host: 'configured', port: '8332', user: 'orchard', pass: PASSWORD};

const BITCOIN: ServiceInputValues = {type: 'core', host: 'bitcoind', port: '8332', user: 'orchard', password: PASSWORD};
const LND: ServiceInputValues = {type: 'lnd', host: 'lnd', port: '10009', macaroon: MACAROON, cert: CERTIFICATE};
const CLN: ServiceInputValues = {type: 'cln', host: 'cln', port: '9736', ca: CERTIFICATE, cert: CERTIFICATE, key: PRIVATE_KEY};
const TAPD: ServiceInputValues = {type: 'tapd', host: 'tapd', port: '10029', macaroon: MACAROON, cert: CERTIFICATE};

describe('ServiceTestService', () => {
	let temp_dir: string;
	let mint: ServiceInputValues;
	let fetch_service: {fetchWithProxy: jest.Mock};
	let service_config_service: {getSource: jest.Mock; getStatus: jest.Mock};
	let call: jest.Mock;
	let channel_close: jest.Mock;
	let sqlite: {pragma: jest.Mock; prepare: jest.Mock; close: jest.Mock};
	let postgres: {on: jest.Mock; connect: jest.Mock; query: jest.Mock; end: jest.Mock; password: string | null};
	let logs: jest.SpiedFunction<any>[];

	/** The service over a config with the given groups */
	function createService(groups: Record<string, unknown> = {}): ServiceTestServiceType {
		const config_service = new ConfigService({server: {assets_dir: '/orchard'}, mode: {docker: false}, ...groups});
		return new ServiceTestService(
			config_service,
			new CredentialService(),
			fetch_service as unknown as FetchService,
			new PrometheusService(fetch_service as unknown as FetchService),
			service_config_service as any,
		);
	}

	/** Every result of a typed test, by target */
	async function testValues(service: ServiceKind, values: ServiceInputValues): Promise<Record<string, ServiceCheckResult>> {
		const results = await createService().test(service, values);
		return Object.fromEntries(results.map((result) => [result.target, result]));
	}

	/** The RPC answers with this info */
	function answerCall(info: object): void {
		call.mockImplementation((_request, _metadata, _options, callback) => callback(null, info));
	}

	/** The RPC fails with this gRPC message */
	function failCall(message: string): void {
		call.mockImplementation((_request, _metadata, _options, callback) => callback(new Error(message), undefined));
	}

	/** Fetch responses by URL suffix */
	function answerFetch(responses: Record<string, () => Promise<any>>): void {
		fetch_service.fetchWithProxy.mockImplementation((url: string) =>
			Object.entries(responses)
				.find(([suffix]) => url.endsWith(suffix))[1]()
				.then((body) => ({ok: true, status: 200, json: async () => body, text: async () => body})),
		);
	}

	beforeEach(() => {
		jest.clearAllMocks();
		temp_dir = mkdtempSync(join(tmpdir(), 'orchard-service-test-'));
		const database = join(temp_dir, 'mint.sqlite3');
		writeFileSync(database, '');
		mint = {type: 'cdk', host: 'mint', port: '8086', database, api: 'https://mint.example', metrics: 'http://mint:9000'};

		call = jest.fn();
		channel_close = jest.fn();
		createGrpcClient.mockReturnValue({GetInfo: call, Getinfo: call, getChannel: () => ({close: channel_close})});
		createGrpcMacaroonChannel.mockReturnValue('MACAROON');
		createGrpcMtlsChannel.mockReturnValue('MTLS');
		createGrpcInsecureChannel.mockReturnValue('INSECURE');
		answerCall({name: 'Mint', version: 'cdk/0.18'});

		sqlite = {pragma: jest.fn(), prepare: jest.fn(() => ({get: jest.fn()})), close: jest.fn()};
		BetterSqlite3.mockImplementation(() => sqlite);
		postgres = {on: jest.fn(), connect: jest.fn(), query: jest.fn(), end: jest.fn(async () => undefined), password: null};
		Client.mockImplementation(() => postgres);

		fetch_service = {fetchWithProxy: jest.fn()};
		answerFetch({
			'/v1/info': async () => ({name: 'Mint', version: 'cdk/0.18', description: 'BODY'}),
			'/metrics': async () => '# TYPE cdk_errors_total counter\ncdk_errors_total 2\n',
			'/': async () => ({result: {chain: 'regtest', blocks: 101}, error: null}),
		});
		service_config_service = {getSource: jest.fn(() => ServiceSource.environment), getStatus: jest.fn(() => [])};
		logs = (['log', 'warn', 'error', 'debug'] as const).map((level) =>
			jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
		);
	});

	afterEach(() => {
		logs.forEach((log) => log.mockRestore());
		rmSync(temp_dir, {recursive: true, force: true});
	});

	describe('probes', () => {
		it('reads the network and height from Bitcoin Core', async () => {
			const {rpc} = await testValues(ServiceKind.bitcoin, BITCOIN);
			expect(rpc).toEqual({
				target: 'rpc',
				outcome: 'connected',
				title: 'Connected',
				address: 'bitcoind:8332',
				diagnostic: null,
				fields: [],
				...NOBODY,
				network: 'regtest',
				block_height: 101,
			});
			const [url, request] = fetch_service.fetchWithProxy.mock.calls[0];
			expect(url).toBe('http://bitcoind:8332/');
			expect(JSON.parse(request.body).method).toBe('getblockchaininfo');
			expect(request.signal).toBeInstanceOf(AbortSignal);
		});

		it.each([
			[
				ServiceKind.lightning,
				LND,
				'MACAROON',
				'Lightning',
				{alias: 'alice', version: '0.19', block_height: 7, chains: [{network: 'regtest'}], identity_pubkey: 'BODY'},
			],
			[
				ServiceKind.lightning,
				CLN,
				'MTLS',
				'Node',
				{alias: 'alice', version: '0.19', blockheight: 7, network: 'regtest', lightning_dir: 'BODY'},
			],
			[
				ServiceKind.taproot_assets,
				TAPD,
				'MACAROON',
				'TaprootAssets',
				{node_alias: 'alice', version: '0.19', block_height: 7, network: 'regtest', block_hash: 'BODY'},
			],
		])('reads who answers from %s with %o', async (service, values, channel, client_class, info) => {
			answerCall(info);
			const {rpc} = await testValues(service, values);
			expect(createGrpcThrowawayChannel).toHaveBeenCalledWith(channel);
			expect(createGrpcClient).toHaveBeenCalledWith(expect.objectContaining({client_class}), channel, '/orchard');
			expect(rpc).toEqual(
				expect.objectContaining({outcome: 'connected', name: 'alice', version: '0.19', network: 'regtest', block_height: 7}),
			);
			expect(JSON.stringify(rpc)).not.toContain('BODY');
			expect(channel_close).toHaveBeenCalledTimes(1);
		});

		it.each([
			['cdk', 'CdkMint', ['1.0.0']],
			['nutshell', 'Mint', []],
		])('calls the %s management RPC with its own client and headers', async (type, client_class, protocol) => {
			const {rpc} = await testValues(ServiceKind.mint, {...mint, type});
			expect(createGrpcClient).toHaveBeenCalledWith(expect.objectContaining({client_class}), 'INSECURE', '/orchard');
			expect(call.mock.calls[0][1].get('x-cdk-protocol-version')).toEqual(protocol);
			expect(rpc).toEqual(expect.objectContaining({outcome: 'connected', name: 'Mint', version: 'cdk/0.18', network: null}));
			expect(channel_close).toHaveBeenCalledTimes(1);
		});

		it('uses mutual TLS for the mint when it is on', async () => {
			await testValues(ServiceKind.mint, {...mint, mtls: true, ca: CERTIFICATE, cert: CERTIFICATE, key: PRIVATE_KEY});
			expect(createGrpcClient).toHaveBeenCalledWith(expect.anything(), 'MTLS', '/orchard');
		});

		it('reads a sqlite mint database once and closes it', async () => {
			const {database} = await testValues(ServiceKind.mint, mint);
			expect(database).toEqual(expect.objectContaining({outcome: 'connected', address: mint.database, ...NOBODY}));
			expect(sqlite.prepare).toHaveBeenCalledWith('SELECT 1');
			expect(sqlite.close).toHaveBeenCalledTimes(1);
		});

		it('reads a postgres mint database within the time limit and closes it', async () => {
			const {database} = await testValues(ServiceKind.mint, {...mint, database: `postgres://u:${PASSWORD}@db:5432/mint`});
			expect(database).toEqual(expect.objectContaining({outcome: 'connected', address: 'db:5432/mint'}));
			expect(Client).toHaveBeenCalledWith(expect.objectContaining({connectionTimeoutMillis: 5000}));
			const [query] = postgres.query.mock.calls[0];
			expect(query.text).toBe('SELECT 1');
			expect(query.query_timeout).toBeLessThanOrEqual(5000);
			expect(postgres.on).toHaveBeenCalledWith('error', expect.any(Function));
			expect(postgres.end).toHaveBeenCalledTimes(1);
		});

		it('reads the name and version from the public URL, and metrics only for a time-limited scrape', async () => {
			const timeout = jest.spyOn(AbortSignal, 'timeout');
			const {api, metrics} = await testValues(ServiceKind.mint, mint);
			expect(api).toEqual(expect.objectContaining({outcome: 'connected', address: 'https://mint.example/v1/info', name: 'Mint'}));
			expect(JSON.stringify(api)).not.toContain('BODY');
			expect(metrics).toEqual(expect.objectContaining({outcome: 'connected', address: 'http://mint:9000/metrics', ...NOBODY}));
			expect(timeout.mock.calls).toEqual([[5000], [5000]]);
			timeout.mockRestore();
		});
	});

	describe('failures', () => {
		it.each([
			[
				'refused',
				'14 UNAVAILABLE: No connection established. Last error: connect ECONNREFUSED',
				'Could not connect',
				['host', 'port'],
			],
			['hung', '4 DEADLINE_EXCEEDED: Deadline exceeded after 5.001s', 'Timed out', ['host', 'port']],
			['macaroon turned down', '2 UNKNOWN: verification failed: signature mismatch', 'Access denied', ['macaroon']],
			['certificate not trusted', '14 UNAVAILABLE: Last error: self-signed certificate', 'Secure connection failed', ['cert']],
		])('reports a gRPC call that is %s and closes its client', async (_label, message, title, fields) => {
			failCall(message);
			const {rpc} = await testValues(ServiceKind.lightning, LND);
			expect(rpc).toEqual({target: 'rpc', outcome: 'failed', title, address: 'lnd:10009', diagnostic: message, fields, ...NOBODY});
			expect(channel_close).toHaveBeenCalledTimes(1);
		});

		it('gives a gRPC call a 5 second deadline', async () => {
			const before = DateTime.now().toMillis();
			await testValues(ServiceKind.lightning, LND);
			const {deadline} = call.mock.calls[0][2];
			expect(deadline.getTime()).toBeGreaterThanOrEqual(before + 5000);
			expect(deadline.getTime()).toBeLessThanOrEqual(DateTime.now().toMillis() + 5000);
		});

		it('closes the client when its answer cannot be read', async () => {
			answerCall(null);
			const {rpc} = await testValues(ServiceKind.lightning, LND);
			expect(rpc.outcome).toBe('failed');
			expect(channel_close).toHaveBeenCalledTimes(1);
		});

		it('calls certificates that do not parse invalid, before a client exists', async () => {
			createGrpcMtlsChannel.mockImplementation(() => {
				throw new Error('key values mismatch');
			});
			const {rpc} = await testValues(ServiceKind.lightning, CLN);
			expect(rpc).toEqual(
				expect.objectContaining({
					outcome: 'invalid',
					address: null,
					diagnostic: 'key values mismatch',
					fields: ['ca', 'cert', 'key'],
				}),
			);
			expect(createGrpcClient).not.toHaveBeenCalled();
		});

		it('reports credentials Bitcoin Core turns down', async () => {
			fetch_service.fetchWithProxy.mockResolvedValue({ok: false, status: 401, json: async () => JSON.parse('')});
			const {rpc} = await testValues(ServiceKind.bitcoin, BITCOIN);
			expect(rpc).toEqual(expect.objectContaining({outcome: 'failed', title: 'Access denied', fields: ['user', 'password']}));
			expect(rpc.diagnostic).toBe('Bitcoin RPC getblockchaininfo: HTTP 401');
		});

		it('does not take any JSON answer for Bitcoin Core', async () => {
			answerFetch({'/': async () => ({result: null, error: null})});
			const {rpc} = await testValues(ServiceKind.bitcoin, BITCOIN);
			expect(rpc).toEqual(expect.objectContaining({outcome: 'failed', title: 'Unexpected answer', fields: ['host', 'port']}));
		});

		it.each([
			['connect', 'timeout expired', 'Timed out', ['database']],
			['connect', 'password authentication failed for user "u"', 'Access denied', ['database']],
			['query', 'Query read timeout', 'Timed out', ['database']],
			[
				'connect',
				'self-signed certificate',
				'Secure connection failed',
				['database', 'database_ca', 'database_cert', 'database_key'],
			],
		])('closes a postgres client whose %s fails with "%s"', async (step, message, title, fields) => {
			postgres[step].mockRejectedValue(new Error(message));
			const {database} = await testValues(ServiceKind.mint, {...mint, database: `postgres://u:${PASSWORD}@db/mint`});
			expect(database).toEqual(expect.objectContaining({outcome: 'failed', title, diagnostic: message, fields}));
			expect(postgres.end).toHaveBeenCalledTimes(1);
		});

		it('closes a sqlite file that is not a database', async () => {
			sqlite.prepare.mockImplementation(() => {
				throw Object.assign(new Error('file is not a database'), {code: 'SQLITE_NOTADB'});
			});
			const {database} = await testValues(ServiceKind.mint, mint);
			expect(database).toEqual(
				expect.objectContaining({outcome: 'failed', diagnostic: 'SQLITE_NOTADB: file is not a database', fields: ['database']}),
			);
			expect(sqlite.close).toHaveBeenCalledTimes(1);
		});

		it('never quotes the body of a page that is not a mint', async () => {
			fetch_service.fetchWithProxy.mockResolvedValue({
				ok: true,
				status: 200,
				json: async () => JSON.parse('<html>BODY</html>'),
				text: async () => '<html>BODY</html>',
			});
			const {api, metrics} = await testValues(ServiceKind.mint, mint);
			expect(api).toEqual(expect.objectContaining({outcome: 'failed', diagnostic: 'HTTP 200 without a JSON body', fields: ['api']}));
			expect(metrics).toEqual(
				expect.objectContaining({
					outcome: 'failed',
					diagnostic: 'No Prometheus metrics at http://mint:9000/metrics',
					fields: ['metrics'],
				}),
			);
		});
	});

	describe('invalid input', () => {
		it.each([
			[ServiceKind.bitcoin, BITCOIN, 'type', undefined, 'Service type is required'],
			[ServiceKind.bitcoin, BITCOIN, 'type', 'knots', 'Invalid Service type: knots'],
			[ServiceKind.bitcoin, BITCOIN, 'host', '', 'RPC host is required'],
			[ServiceKind.bitcoin, BITCOIN, 'port', '70000', 'RPC port must be a number from 1 to 65535'],
			[ServiceKind.bitcoin, BITCOIN, 'user', undefined, 'RPC user is required'],
			[ServiceKind.bitcoin, BITCOIN, 'password', undefined, 'RPC password is required'],
			[ServiceKind.lightning, LND, 'macaroon', undefined, 'Macaroon is required'],
			[ServiceKind.lightning, LND, 'macaroon', '/etc/hosts', 'Macaroon must be a .macaroon file or its hex'],
			[ServiceKind.lightning, LND, 'cert', 'plain text', 'Certificate must be a PEM certificate file or its text'],
			[ServiceKind.lightning, CLN, 'ca', undefined, 'CA certificate is required'],
			[ServiceKind.lightning, CLN, 'key', CERTIFICATE, 'Client key must be a PEM private key file or its text'],
			[ServiceKind.taproot_assets, TAPD, 'macaroon', undefined, 'Macaroon is required'],
			[ServiceKind.taproot_assets, TAPD, 'cert', undefined, 'Certificate is required'],
		])('%s with %o is invalid for %s = %p', async (service, values, field, value, diagnostic) => {
			const {rpc} = await testValues(service, {...values, [field]: value});
			expect(rpc).toEqual({
				target: 'rpc',
				outcome: 'invalid',
				title: 'Invalid connection details',
				address: null,
				diagnostic,
				fields: [field],
				...NOBODY,
			});
			expect(createGrpcClient).not.toHaveBeenCalled();
			expect(fetch_service.fetchWithProxy).not.toHaveBeenCalled();
		});

		it.each([
			['rpc', 'key', {mtls: true, ca: CERTIFICATE, cert: CERTIFICATE}, 'Client key is required'],
			['database', 'database', {database: undefined}, 'Database is required'],
			['database', 'database', {database: '/nope.sqlite3'}, 'Database file not found.'],
			[
				'database',
				'database',
				{database: `postgre://u:${PASSWORD}@db/mint`},
				'Unknown Database scheme — use postgres:// or postgresql://',
			],
			[
				'database',
				'database_ca',
				{database: 'postgres://db/mint?sslmode=verify-full', database_ca: 'text'},
				'Database CA certificate must be a PEM certificate file or its text',
			],
			['api', 'api', {api: undefined}, 'Public URL is required'],
			['api', 'api', {api: 'ftp://mint'}, 'Public URL must be an http:// or https:// URL'],
			['metrics', 'metrics', {metrics: 'mint:9000'}, 'Metrics URL must be an http:// or https:// URL'],
		])('the mint %s check is invalid on %s and the others still run', async (target, field, values, diagnostic) => {
			const results = await testValues(ServiceKind.mint, {...mint, ...values});
			const {[target]: invalid, ...others} = results;
			expect(invalid).toEqual(expect.objectContaining({outcome: 'invalid', address: null, diagnostic, fields: [field]}));
			expect(Object.values(others).map((result) => result.outcome)).toEqual(['connected', 'connected', 'connected']);
		});
	});

	describe('mint checks', () => {
		it('finishes the others while one hangs', async () => {
			let abort: (error: Error) => void;
			answerFetch({
				'/v1/info': () => new Promise((_resolve, reject) => (abort = reject)),
				'/metrics': async () => '# TYPE cdk_errors_total counter\n',
			});
			const results = testValues(ServiceKind.mint, mint);
			await new Promise((resolve) => setImmediate(resolve));
			expect(channel_close).toHaveBeenCalledTimes(1);
			expect(sqlite.close).toHaveBeenCalledTimes(1);
			expect(fetch_service.fetchWithProxy).toHaveBeenCalledWith('http://mint:9000/metrics', expect.anything());
			abort(Object.assign(new Error('The operation was aborted.'), {name: 'AbortError'}));
			const {rpc, database, api, metrics} = await results;
			expect([rpc, database, metrics].map((result) => result.outcome)).toEqual(['connected', 'connected', 'connected']);
			expect(api).toEqual(expect.objectContaining({outcome: 'failed', title: 'Timed out', diagnostic: 'timed out after 5000ms'}));
		});

		it('returns every failure when all of them fail', async () => {
			failCall('14 UNAVAILABLE: connect ECONNREFUSED');
			sqlite.prepare.mockImplementation(() => {
				throw new Error('disk I/O error');
			});
			fetch_service.fetchWithProxy.mockRejectedValue(new Error('connect ECONNREFUSED'));
			const results = await testValues(ServiceKind.mint, mint);
			expect(Object.keys(results)).toEqual(['rpc', 'database', 'api', 'metrics']);
			expect(Object.values(results).map((result) => result.outcome)).toEqual(['failed', 'failed', 'failed', 'failed']);
		});
	});

	describe('values left out', () => {
		it('tests the service as configured', async () => {
			const [rpc] = await createService({bitcoin: CONFIGURED_BITCOIN}).test(ServiceKind.bitcoin);
			expect(rpc).toEqual(expect.objectContaining({outcome: 'connected', address: 'configured:8332'}));
			expect(fetch_service.fetchWithProxy.mock.calls[0][1].headers.Authorization).toBe(`Basic ${BASIC_TOKEN}`);
		});

		it('names the env variable of a service env owns, and the field otherwise', async () => {
			const service = createService({bitcoin: {...CONFIGURED_BITCOIN, port: 'x'}});
			expect((await service.test(ServiceKind.bitcoin))[0].diagnostic).toContain('BITCOIN_RPC_PORT must be');
			service_config_service.getSource.mockReturnValue(ServiceSource.none);
			expect((await service.test(ServiceKind.bitcoin))[0].diagnostic).toContain('RPC port must be');
		});

		it('gives the reason a service is held off on each of its connections', async () => {
			const error = 'MINT_DATABASE file not found.';
			service_config_service.getStatus.mockReturnValue([{service: ServiceKind.mint, error}]);
			const results = await createService({cashu: normalizeServiceConfig(ServiceKind.mint, {})}).test(ServiceKind.mint);
			expect(results.map((result) => result.target)).toEqual(['rpc', 'database', 'api']);
			results.forEach((result) =>
				expect(result).toEqual(expect.objectContaining({outcome: 'invalid', diagnostic: error, fields: []})),
			);
		});

		it.each([
			[ServiceSource.environment, true],
			[ServiceSource.orchard, false],
		])('explains Docker paths for a mint %s owns: %s', async (source, is_explained) => {
			const cashu = normalizeServiceConfig(ServiceKind.mint, {type: 'cdk', database: join(temp_dir, 'missing.sqlite3')});
			service_config_service.getSource.mockReturnValue(source);
			const results = await createService({cashu, mode: {docker: true}}).test(ServiceKind.mint);
			const database = results.find((result) => result.target === 'database');
			expect(database.diagnostic).toContain('file not found.');
			expect(database.diagnostic.includes('MINT_DATANAME')).toBe(is_explained);
		});

		it('lets pg find the password as the running service does', async () => {
			const cashu = normalizeServiceConfig(ServiceKind.mint, {type: 'nutshell', database: 'postgres://u@db/mint'});
			postgres.password = 'from-env';
			await createService({cashu}).test(ServiceKind.mint);
			expect(postgres.password).toBe('from-env');
		});
	});

	describe('values given', () => {
		const configured = {
			bitcoin: CONFIGURED_BITCOIN,
			lightning: {type: 'lnd', host: 'configured', port: '10009', macaroon: MACAROON, cert: CERTIFICATE},
		};

		it.each([
			[ServiceKind.bitcoin, {...BITCOIN, host: 'attacker', password: undefined}, 'password'],
			[ServiceKind.bitcoin, {...BITCOIN, host: 'attacker', password: null}, 'password'],
			[ServiceKind.lightning, {...LND, host: 'attacker', macaroon: undefined}, 'macaroon'],
		])('never sends a configured %s credential to a typed address', async (service, values, field) => {
			const results = await createService(configured).test(service, values);
			expect(results).toEqual([expect.objectContaining({outcome: 'invalid', fields: [field]})]);
			expect(fetch_service.fetchWithProxy).not.toHaveBeenCalled();
			expect(createGrpcMacaroonChannel).not.toHaveBeenCalled();
		});

		it('takes empty values as typed, not as left out', async () => {
			const results = await createService(configured).test(ServiceKind.bitcoin, {});
			expect(results).toEqual([expect.objectContaining({outcome: 'invalid', fields: ['type']})]);
		});

		it('ignores why the configured service is held off', async () => {
			service_config_service.getStatus.mockReturnValue([{service: ServiceKind.bitcoin, error: 'Invalid BITCOIN_TYPE: knots'}]);
			expect((await testValues(ServiceKind.bitcoin, BITCOIN)).rpc.outcome).toBe('connected');
		});

		it('keeps pg from filling in a password that was not typed', async () => {
			postgres.password = 'from-env';
			await testValues(ServiceKind.mint, {...mint, database: 'postgres://u@db/mint'});
			expect(postgres.password).toBe('');
		});
	});

	describe('secrets', () => {
		it.each([
			[ServiceKind.bitcoin, BITCOIN],
			[ServiceKind.lightning, LND],
			[ServiceKind.lightning, CLN],
			[ServiceKind.taproot_assets, TAPD],
			[ServiceKind.mint, {type: 'cdk', host: 'mint', port: '1', database: `postgres://u:${PASSWORD}@db/mint`, api: 'https://mint'}],
		])('stay out of the result and the logs when %s echoes them', async (service, values) => {
			const echo = `sent ${PASSWORD} ${BASIC_TOKEN} ${MACAROON} ${PRIVATE_KEY} postgres://u:${PASSWORD}@db https://mint?key=QUERY`;
			failCall(echo);
			postgres.connect.mockRejectedValue(new Error(echo));
			fetch_service.fetchWithProxy.mockRejectedValue(new Error(echo));
			const results = await createService().test(service, values);
			const output = JSON.stringify([results, logs.map((log) => log.mock.calls)]);
			const used = {
				[ServiceKind.bitcoin]: [PASSWORD, BASIC_TOKEN],
				[ServiceKind.lightning]: values.type === 'lnd' ? [MACAROON] : [],
				[ServiceKind.taproot_assets]: [MACAROON],
				[ServiceKind.mint]: [PASSWORD],
			}[service];
			expect(results[0].outcome).toBe('failed');
			expect(results[0].diagnostic).toContain('[redacted]');
			[...used, 'KEYBODY', `u:${PASSWORD}`, 'QUERY'].forEach((secret) => expect(output).not.toContain(secret));
			logs.forEach((log) => expect(log).not.toHaveBeenCalled());
		});

		it('stay out of the name of what answered', async () => {
			answerCall({alias: `got ${MACAROON}`, version: PRIVATE_KEY});
			const {rpc} = await testValues(ServiceKind.lightning, LND);
			expect(rpc).toEqual(expect.objectContaining({name: 'got [redacted]', version: '[redacted]'}));
		});
	});
});

/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
import {Logger} from '@nestjs/common';
/* Application Dependencies */
import {mockGrpcModules} from '#server/test/grpc-esm-mocks';
import {CredentialService} from '#server/modules/credential/credential.service';
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Local Dependencies */
import type {CdkService as CdkServiceType} from './cdk.service.js';

jest.unstable_mockModule('#server/modules/cashu/mintdb/cashumintdb.helpers', () => ({
	buildDynamicQuery: jest.fn().mockReturnValue({sql: 'SQL', params: []}),
	buildCountQuery: jest.fn().mockReturnValue({sql: 'COUNTSQL', params: []}),
	queryRows: jest.fn(),
	queryRow: jest.fn().mockResolvedValue({count: 1}),
	extractRequestString: jest.fn().mockImplementation((s: string) => s?.replace(/^.*:/, '')),
	convertDateToUnixTimestamp: jest.fn((v: any) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : null)),
}));
const helpers = (await import('#server/modules/cashu/mintdb/cashumintdb.helpers')) as any;
const {proto_loader, grpc} = await mockGrpcModules();
const {CdkService} = await import('./cdk.service.js');

describe('CdkService', () => {
	let cdkService: CdkServiceType;
	let configService: jest.Mocked<ConfigService>;
	let credentialService: jest.Mocked<CredentialService>;
	let serviceLifecycleService: ServiceLifecycleService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CdkService,
				ServiceLifecycleService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: CredentialService, useValue: {loadPemOrPath: jest.fn()}},
			],
		}).compile();

		jest.clearAllMocks();

		cdkService = module.get(CdkService);
		configService = module.get(ConfigService);
		credentialService = module.get(CredentialService);
		serviceLifecycleService = module.get(ServiceLifecycleService);
	});

	it('should be defined', () => {
		expect(cdkService).toBeDefined();
	});

	describe('restart', () => {
		/** Point the config at an insecure mint RPC host, or at none */
		function useHost(host: string | undefined): void {
			configService.get.mockImplementation((key: string) => {
				if (key === 'cashu') return {rpc_host: host, rpc_port: 8086};
				if (key === 'server.assets_dir') return '/orchard';
				return undefined as any;
			});
		}

		beforeEach(() => {
			jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined as any);
			jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined as any);
			proto_loader.loadSync.mockReturnValue({});
			const CdkMint = jest.fn((url: string) => ({url}));
			grpc.loadPackageDefinition.mockReturnValue({cdk_mint_management_v1: {CdkMint}});
		});

		it('keeps its credentials until a restart, then builds from current config', async () => {
			useHost('mint-a');
			expect((cdkService.initializeGrpcClient() as any).url).toBe('mint-a:8086');
			useHost('mint-b');
			expect((cdkService.initializeGrpcClient() as any).url).toBe('mint-a:8086');
			await serviceLifecycleService.restart(ServiceKind.mint);
			expect((cdkService.initializeGrpcClient() as any).url).toBe('mint-b:8086');
		});

		it('builds nothing once the mint RPC is no longer configured', async () => {
			useHost('mint-a');
			cdkService.initializeGrpcClient();
			useHost(undefined);
			await serviceLifecycleService.restart(ServiceKind.mint);
			expect(cdkService.initializeGrpcClient()).toBeUndefined();
		});
	});

	it('returns undefined client when credentials missing', () => {
		const warn_spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined as any);
		const client = cdkService.initializeGrpcClient();
		expect(client).toBeUndefined();
		expect(warn_spy).toHaveBeenCalled();
	});

	it('initializes client when credentials present', () => {
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'cashu':
					return {rpc_key: 'KEY', rpc_cert: 'CERT', rpc_ca: 'CA', rpc_mtls: true, rpc_host: 'localhost', rpc_port: 3333};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		credentialService.loadPemOrPath.mockReturnValue(Buffer.from('x'));
		const createSsl = jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
		proto_loader.loadSync.mockReturnValue({});
		grpc.loadPackageDefinition.mockReturnValue({cdk_mint_management_v1: {CdkMint: jest.fn()}});
		cdkService.initializeGrpcClient();
		expect(createSsl).toHaveBeenCalled();
		expect(proto_loader.loadSync).toHaveBeenCalledWith(['/orchard/proto/cdk/cdk-mint-rpc.proto'], expect.any(Object));
		expect(grpc.loadPackageDefinition).toHaveBeenCalled();
	});

	it('initializes client with docker channel options when host.docker.internal', () => {
		const CdkMintMock = jest.fn();
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'cashu':
					return {
						rpc_key: 'KEY',
						rpc_cert: 'CERT',
						rpc_ca: 'CA',
						rpc_mtls: true,
						rpc_host: 'host.docker.internal',
						rpc_port: 3333,
					};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		credentialService.loadPemOrPath.mockReturnValue(Buffer.from('x'));
		jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
		proto_loader.loadSync.mockReturnValue({});
		grpc.loadPackageDefinition.mockReturnValue({cdk_mint_management_v1: {CdkMint: CdkMintMock}});
		cdkService.initializeGrpcClient();
		expect(CdkMintMock).toHaveBeenCalled();
		const args = CdkMintMock.mock.calls[0];
		expect(args[2]).toMatchObject({
			'grpc.ssl_target_name_override': 'localhost',
			'grpc.default_authority': 'localhost',
		});
	});

	it('initializes client with insecure credentials when rpc_mtls is false', () => {
		const CdkMintMock = jest.fn();
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'cashu':
					return {rpc_mtls: false, rpc_host: 'localhost', rpc_port: 3333};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		const log_spy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined as any);
		const createInsecure = jest.spyOn(grpc.credentials, 'createInsecure').mockReturnValue({} as any);
		const createSsl = jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
		proto_loader.loadSync.mockReturnValue({});
		grpc.loadPackageDefinition.mockReturnValue({cdk_mint_management_v1: {CdkMint: CdkMintMock}});
		const client = cdkService.initializeGrpcClient();
		expect(client).toBeDefined();
		expect(createInsecure).toHaveBeenCalled();
		expect(createSsl).not.toHaveBeenCalled();
		expect(credentialService.loadPemOrPath).not.toHaveBeenCalled();
		expect(log_spy).toHaveBeenCalledWith('CdkMint gRPC client initialized with INSECURE connection');
	});

	it('initializes the wallet client from the wallet proto, sharing the mint client credentials', () => {
		const CdkMintMock = jest.fn();
		const WalletServiceMock = jest.fn();
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'cashu':
					return {rpc_mtls: false, rpc_host: 'localhost', rpc_port: 3333};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		const createInsecure = jest.spyOn(grpc.credentials, 'createInsecure').mockReturnValue({} as any);
		proto_loader.loadSync.mockReturnValue({});
		grpc.loadPackageDefinition.mockReturnValue({
			cdk_mint_management_v1: {CdkMint: CdkMintMock},
			cdk_mint_wallet_v1: {WalletService: WalletServiceMock},
		});
		cdkService.initializeGrpcClient();
		const client = cdkService.initializeWalletClient();
		expect(client).toBeDefined();
		expect(proto_loader.loadSync.mock.calls[1][0]).toEqual([expect.stringMatching(/proto\/cdk\/wallet\.proto$/)]);
		expect(createInsecure).toHaveBeenCalledTimes(1);
		expect(WalletServiceMock.mock.calls[0]).toEqual(CdkMintMock.mock.calls[0]);
	});

	it('logs error and returns undefined if proto load fails', () => {
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined as any);
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'cashu':
					return {rpc_key: 'KEY', rpc_cert: 'CERT', rpc_ca: 'CA', rpc_host: 'localhost', rpc_port: 3333};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		credentialService.loadPemOrPath.mockReturnValue(Buffer.from('x'));
		proto_loader.loadSync.mockImplementation(() => {
			throw new Error('boom');
		});
		const client = cdkService.initializeGrpcClient();
		expect(client).toBeUndefined();
		expect(error_spy).toHaveBeenCalled();
	});

	it('logs a credential that cannot be loaded once for both clients, as an error, and builds neither', () => {
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined as any);
		configService.get.mockImplementation((key: string) =>
			key === 'cashu'
				? {rpc_mtls: true, rpc_key: '/key', rpc_cert: '/cert', rpc_ca: '/ca', rpc_host: 'mint', rpc_port: 3333}
				: '/orchard',
		);
		credentialService.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('CDK client key', 'Cannot read CDK client key');
		});
		expect(cdkService.initializeGrpcClient()).toBeUndefined();
		expect(cdkService.initializeWalletClient()).toBeUndefined();
		expect(error_spy.mock.calls).toEqual([['Cannot read CDK client key']]);
		error_spy.mockRestore();
	});

	it('listMeltQuotes maps request using extractRequestString', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{id: 'q1', request: 'bolt11:lnbc123', unit: 'sat', state: 'PAID', created_time: 1},
		]);
		const out = await cdkService.listMeltQuotes({} as any);
		expect(out[0].request).toBe('lnbc123');
	});

	it('listMeltQuotes leaves request unchanged when extractRequestString falsy', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{id: 'q1', request: 'nostr:xyz', unit: 'sat', state: 'PAID', created_time: 1},
		]);
		(helpers.extractRequestString as jest.Mock).mockReturnValueOnce('');
		const out = await cdkService.listMeltQuotes({} as any);
		expect(out[0].request).toBe('nostr:xyz');
	});

	it('listMeltQuotes propagates query error', async () => {
		(helpers.queryRows as jest.Mock).mockRejectedValueOnce(new Error('fail'));
		await expect(cdkService.listMeltQuotes({} as any)).rejects.toThrow('fail');
	});

	it('listProofGroups groups amounts and sums', async () => {
		(helpers.buildDynamicQuery as jest.Mock).mockReturnValue({sql: 'SQL', params: []});
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{created_time: 10, keyset_id: 'k1', unit: 'sat', state: 'SPENT', amounts: '[1,2]'},
			{created_time: 10, keyset_id: 'k2', unit: 'sat', state: 'SPENT', amounts: '[3]'},
		]);
		const out = await cdkService.listProofGroups({} as any);
		expect(out).toHaveLength(1);
		expect(out[0].amount).toBe(6);
		expect(out[0].keyset_ids).toEqual(['k1', 'k2']);
	});

	it('listProofGroups supports array amounts, multiple groups and empty input', async () => {
		(helpers.buildDynamicQuery as jest.Mock).mockReturnValue({sql: 'SQL', params: []});
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{created_time: 10, keyset_id: 'k1', unit: 'sat', state: 'SPENT', amounts: [1]},
			{created_time: 10, keyset_id: 'k2', unit: 'sat', state: 'SPENT', amounts: '[2]'},
			{created_time: 11, keyset_id: 'k9', unit: 'sat', state: 'SPENT', amounts: '[3]'},
		]);
		const out = await cdkService.listProofGroups({} as any);
		expect(out).toHaveLength(2);
		const g1 = out.find((g) => g.created_time === 10);
		expect(g1.amount).toBe(3);
		const g2 = out.find((g) => g.created_time === 11);
		expect(g2.amount).toBe(3);

		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([]);
		const empty = await cdkService.listProofGroups({} as any);
		expect(empty).toEqual([]);
	});

	it('listProofGroups rejects on invalid JSON amounts', async () => {
		(helpers.buildDynamicQuery as jest.Mock).mockReturnValue({sql: 'SQL', params: []});
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{created_time: 10, keyset_id: 'k1', unit: 'sat', state: 'SPENT', amounts: 'not-json'},
		]);
		await expect(cdkService.listProofGroups({} as any)).rejects.toThrow();
	});

	/* Postgres returns BIGINT columns as strings; CDK service must coerce timestamp fields to numbers so that
	   downstream consumers (analytics, luxon) receive the declared `number` type. These tests feed string
	   timestamps to simulate the pg transport and assert the service repairs the type at its boundary. */

	it('listSwaps coerces string created_time from pg BIGINT to number', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{operation_id: 'op1', keyset_ids: 'k1,k2', unit: 'sat', amount: 100, created_time: '1745262864', fee: 0},
		]);
		const out = await cdkService.listSwaps({} as any);
		expect(typeof out[0].created_time).toBe('number');
		expect(out[0].created_time).toBe(1745262864);
	});

	it('listMeltQuotes coerces string created_time and paid_time to number', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{id: 'q1', request: 'bolt11:lnbc', unit: 'sat', state: 'PAID', created_time: '1745262864', paid_time: '1745262900'},
		]);
		const out = await cdkService.listMeltQuotes({} as any);
		expect(typeof out[0].created_time).toBe('number');
		expect(out[0].created_time).toBe(1745262864);
		expect(out[0].paid_time).toBe(1745262900);
	});

	it('listMeltQuotes preserves null paid_time', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{id: 'q1', request: 'bolt11:lnbc', unit: 'sat', state: 'UNPAID', created_time: 1, paid_time: null},
		]);
		const out = await cdkService.listMeltQuotes({} as any);
		expect(out[0].paid_time).toBeNull();
	});

	it('listMintQuotes coerces string timestamps and preserves nullable fields', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{
				id: 'q1',
				amount: 10,
				unit: 'sat',
				request: 'r',
				state: 'UNPAID',
				created_time: '1745262864',
				issued_time: null,
				paid_time: null,
			},
		]);
		const out = await cdkService.listMintQuotes({} as any);
		expect(typeof out[0].created_time).toBe('number');
		expect(out[0].created_time).toBe(1745262864);
		expect(out[0].issued_time).toBeNull();
		expect(out[0].paid_time).toBeNull();
	});

	it('listProofs coerces string created_time', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{amount: 1, keyset_id: 'k1', unit: 'sat', state: 'SPENT', created_time: '1745262864'},
		]);
		const out = await cdkService.listProofs({} as any);
		expect(typeof out[0].created_time).toBe('number');
		expect(out[0].created_time).toBe(1745262864);
	});

	it('listPromises coerces string created_time', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([{amount: 1, keyset_id: 'k1', unit: 'sat', created_time: '1745262864'}]);
		const out = await cdkService.listPromises({} as any);
		expect(typeof out[0].created_time).toBe('number');
		expect(out[0].created_time).toBe(1745262864);
	});

	it('listProofGroups coerces string created_time on the grouped output', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{created_time: '1745262864', keyset_id: 'k1', unit: 'sat', state: 'SPENT', amounts: '[1]'},
		]);
		const out = await cdkService.listProofGroups({} as any);
		expect(typeof out[0].created_time).toBe('number');
		expect(out[0].created_time).toBe(1745262864);
	});

	it('listMintQuotes coerces string issued_time and paid_time when non-null', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{
				id: 'q1',
				amount: 10,
				unit: 'sat',
				request: 'r',
				state: 'ISSUED',
				created_time: '1745262864',
				issued_time: '1745262900',
				paid_time: '1745262899',
			},
		]);
		const out = await cdkService.listMintQuotes({} as any);
		expect(typeof out[0].issued_time).toBe('number');
		expect(out[0].issued_time).toBe(1745262900);
		expect(typeof out[0].paid_time).toBe('number');
		expect(out[0].paid_time).toBe(1745262899);
	});

	it('listMintQuotes treats undefined nullable fields as null', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValueOnce([
			{id: 'q1', amount: 10, unit: 'sat', request: 'r', state: 'UNPAID', created_time: 1},
		]);
		const out = await cdkService.listMintQuotes({} as any);
		expect(out[0].issued_time).toBeNull();
		expect(out[0].paid_time).toBeNull();
	});

	it('lookupMintQuote coerces string created_time and returns null when not found', async () => {
		(helpers.queryRow as jest.Mock).mockResolvedValueOnce({
			id: 'q1',
			amount: 10,
			unit: 'sat',
			request: 'r',
			state: 'UNPAID',
			created_time: '1745262864',
		});
		const out = await cdkService.lookupMintQuote({} as any, 'q1');
		expect(typeof out!.created_time).toBe('number');
		expect(out!.created_time).toBe(1745262864);

		(helpers.queryRow as jest.Mock).mockResolvedValueOnce(undefined);
		const missing = await cdkService.lookupMintQuote({} as any, 'missing');
		expect(missing).toBeNull();
	});

	it('lookupMeltQuote coerces string timestamps and preserves null paid_time', async () => {
		(helpers.queryRow as jest.Mock).mockResolvedValueOnce({
			id: 'q1',
			unit: 'sat',
			amount: 10,
			request: 'r',
			fee_reserve: 0,
			state: 'PAID',
			payment_preimage: null,
			request_lookup_id: null,
			msat_to_pay: null,
			created_time: '1745262864',
			paid_time: '1745262900',
			payment_method: 'bolt11',
		});
		const out = await cdkService.lookupMeltQuote({} as any, 'q1');
		expect(typeof out!.created_time).toBe('number');
		expect(out!.created_time).toBe(1745262864);
		expect(typeof out!.paid_time).toBe('number');
		expect(out!.paid_time).toBe(1745262900);

		(helpers.queryRow as jest.Mock).mockResolvedValueOnce({
			id: 'q2',
			unit: 'sat',
			amount: 10,
			request: 'r',
			fee_reserve: 0,
			state: 'UNPAID',
			payment_preimage: null,
			request_lookup_id: null,
			msat_to_pay: null,
			created_time: 1,
			paid_time: null,
			payment_method: 'bolt11',
		});
		const unpaid = await cdkService.lookupMeltQuote({} as any, 'q2');
		expect(unpaid!.paid_time).toBeNull();

		(helpers.queryRow as jest.Mock).mockResolvedValueOnce(undefined);
		const missing = await cdkService.lookupMeltQuote({} as any, 'missing');
		expect(missing).toBeNull();
	});

	it('countMintQuotes and countMeltQuotes return row.count', async () => {
		(helpers.buildCountQuery as jest.Mock).mockReturnValueOnce({sql: 'SELECT 1;', params: ['a']});
		(helpers.queryRow as jest.Mock).mockResolvedValueOnce({count: 7});
		await expect(cdkService.countMintQuotes({} as any)).resolves.toBe(7);

		(helpers.buildCountQuery as jest.Mock).mockReturnValueOnce({sql: 'SELECT 2;', params: ['b']});
		(helpers.queryRow as jest.Mock).mockResolvedValueOnce({count: 5});
		await expect(cdkService.countMeltQuotes({} as any)).resolves.toBe(5);
	});

	it('balances and keysets pass-through queries', async () => {
		(helpers.queryRows as jest.Mock).mockResolvedValue([]);
		await cdkService.getBalances({} as any);
		let call = (helpers.queryRows as jest.Mock).mock.calls[(helpers.queryRows as jest.Mock).mock.calls.length - 1];
		expect(call[2]).toEqual([]);

		(helpers.queryRows as jest.Mock).mockResolvedValue([]);
		await cdkService.getBalances({} as any, 'kid');
		call = (helpers.queryRows as jest.Mock).mock.calls[(helpers.queryRows as jest.Mock).mock.calls.length - 1];
		expect(call[1]).toContain('WHERE ka.keyset_id = ?');
		expect(call[2]).toEqual(['kid']);

		(helpers.queryRows as jest.Mock).mockResolvedValue([]);
		await cdkService.getBalancesIssued({} as any);
		call = (helpers.queryRows as jest.Mock).mock.calls[(helpers.queryRows as jest.Mock).mock.calls.length - 1];
		expect(call[1]).toContain('total_issued AS balance');
		expect(call[1]).toContain('FROM keyset_amounts');

		(helpers.queryRows as jest.Mock).mockResolvedValue([]);
		await cdkService.getBalancesRedeemed({} as any);
		call = (helpers.queryRows as jest.Mock).mock.calls[(helpers.queryRows as jest.Mock).mock.calls.length - 1];
		expect(call[1]).toContain('total_redeemed AS balance');
		expect(call[1]).toContain('FROM keyset_amounts');

		(helpers.queryRows as jest.Mock).mockResolvedValue([]);
		await cdkService.getKeysets({} as any);
		call = (helpers.queryRows as jest.Mock).mock.calls[(helpers.queryRows as jest.Mock).mock.calls.length - 1];
		expect(call[1]).toContain('unit != ?');
		// NULLIF so a 0 (epoch) stamp reads as "no expiry", matching the nutshell mapper.
		expect(call[1]).toContain('NULLIF(valid_to, 0) AS final_expiry');
		expect(call[2]).toEqual(['auth']);
	});
});

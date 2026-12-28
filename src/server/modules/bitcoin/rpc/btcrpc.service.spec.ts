/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
import {Logger} from '@nestjs/common';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Native Dependencies */
import {CoreService} from '#server/modules/bitcoin/core/core.service';
/* Local Dependencies */
import {BitcoinRpcService} from './btcrpc.service.js';
import {BitcoinType} from '#server/modules/bitcoin/bitcoin.enums';

describe('BitcoinRpcService', () => {
	let bitcoinRpcService: BitcoinRpcService;
	let configService: jest.Mocked<ConfigService>;
	let coreService: jest.Mocked<CoreService>;
	let serviceLifecycleService: ServiceLifecycleService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				BitcoinRpcService,
				ServiceLifecycleService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: CoreService, useValue: {initializeRpc: jest.fn(), makeRpcRequest: jest.fn()}},
			],
		}).compile();

		bitcoinRpcService = module.get<BitcoinRpcService>(BitcoinRpcService);
		configService = module.get(ConfigService);
		coreService = module.get(CoreService);
		serviceLifecycleService = module.get(ServiceLifecycleService);
		// make service think we're CORE
		configService.get.mockReturnValue(BitcoinType.CORE);
		await bitcoinRpcService.onModuleInit();
	});

	it('should be defined', () => {
		expect(bitcoinRpcService).toBeDefined();
	});

	it('initializes CORE rpc on module init', async () => {
		expect(coreService.initializeRpc).toHaveBeenCalled();
	});

	it('delegates blockchain calls to CoreService', async () => {
		coreService.makeRpcRequest.mockResolvedValueOnce(100);
		await expect(bitcoinRpcService.getBitcoinBlockCount()).resolves.toBe(100);
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblockcount', [], {});

		coreService.makeRpcRequest.mockResolvedValueOnce({chain: 'regtest'} as any);
		await bitcoinRpcService.getBitcoinBlockchainInfo();
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblockchaininfo', [], {});

		coreService.makeRpcRequest.mockResolvedValueOnce({} as any);
		await bitcoinRpcService.getBitcoinBlock('h');
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblock', ['h', 2], {});

		coreService.makeRpcRequest.mockResolvedValueOnce('h');
		await bitcoinRpcService.getBitcoinBlockHash(5);
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblockhash', [5], {});

		coreService.makeRpcRequest.mockResolvedValueOnce({} as any);
		await bitcoinRpcService.getBitcoinBlockHeader('h');
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblockheader', ['h', true], {});

		coreService.makeRpcRequest.mockResolvedValueOnce('raw');
		await bitcoinRpcService.getBitcoinBlockRaw('h');
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblock', ['h', 0], {});
	});

	it('delegates network/mempool/mining/utilities calls', async () => {
		coreService.makeRpcRequest.mockResolvedValueOnce({} as any);
		await bitcoinRpcService.getBitcoinNetworkInfo();
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getnetworkinfo', [], {});

		coreService.makeRpcRequest.mockResolvedValueOnce({} as any);
		await bitcoinRpcService.getBitcoinMempoolInfo();
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getmempoolinfo', [], {});

		coreService.makeRpcRequest.mockResolvedValueOnce({} as any);
		await bitcoinRpcService.getBitcoinBlockTemplate();
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblocktemplate', [{rules: ['segwit'], mode: 'template'}], {});

		coreService.makeRpcRequest.mockResolvedValueOnce({} as any);
		await bitcoinRpcService.getBitcoinFeeEstimate(6);
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('estimatesmartfee', [6], {});
	});

	it("passes a caller's options through, so a strict read reaches CoreService strict", async () => {
		const strict = {strict: true, timeout_ms: 5_000};
		coreService.makeRpcRequest.mockResolvedValueOnce(null);
		await expect(bitcoinRpcService.getBitcoinTxOut('ab', 1, strict)).resolves.toBeNull();
		expect(coreService.makeRpcRequest).toHaveBeenCalledWith('gettxout', ['ab', 1, true], strict);
	});

	describe('restart', () => {
		it('rebuilds the node RPC and learns the chain again', async () => {
			coreService.makeRpcRequest.mockResolvedValueOnce({chain: 'signet'});
			await serviceLifecycleService.restart(ServiceKind.bitcoin);
			coreService.makeRpcRequest.mockResolvedValueOnce({chain: 'regtest'});
			await serviceLifecycleService.restart(ServiceKind.bitcoin);
			coreService.makeRpcRequest.mockResolvedValueOnce({});
			await bitcoinRpcService.getBitcoinBlockTemplate();
			expect(coreService.initializeRpc).toHaveBeenCalledTimes(3);
			expect(coreService.makeRpcRequest).toHaveBeenLastCalledWith('getblocktemplate', [{rules: ['segwit'], mode: 'template'}], {});
		});

		it('learns the chain within a time limit', () => {
			expect(coreService.makeRpcRequest).toHaveBeenCalledWith('getblockchaininfo', [], {strict: true, timeout_ms: 10_000});
		});

		it('warns with the reason when the node cannot be reached', async () => {
			const warn_spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
			coreService.makeRpcRequest.mockRejectedValueOnce(new Error('Bitcoin RPC getblockchaininfo: ECONNREFUSED'));
			await serviceLifecycleService.restart(ServiceKind.bitcoin);
			expect(warn_spy).toHaveBeenCalledWith('Failed to fetch chain info during init: Bitcoin RPC getblockchaininfo: ECONNREFUSED');
			warn_spy.mockRestore();
		});

		it('looks up no chain and warns of nothing when no node is configured', async () => {
			const warn_spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
			configService.get.mockReturnValue(undefined);
			coreService.makeRpcRequest.mockClear();
			await serviceLifecycleService.restart(ServiceKind.bitcoin);
			expect(coreService.makeRpcRequest).not.toHaveBeenCalled();
			expect(warn_spy).not.toHaveBeenCalled();
			warn_spy.mockRestore();
		});

		it('does not let a chain lookup from before a restart set the chain', async () => {
			let answer: (info: any) => void = () => undefined;
			coreService.makeRpcRequest
				.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
				.mockResolvedValueOnce({chain: 'regtest'})
				.mockResolvedValueOnce({})
				.mockResolvedValueOnce({});
			const stale_template = bitcoinRpcService.getBitcoinBlockTemplate();
			await serviceLifecycleService.restart(ServiceKind.bitcoin);
			answer({chain: 'signet'});
			await stale_template;
			await bitcoinRpcService.getBitcoinBlockTemplate();
			expect(coreService.makeRpcRequest).toHaveBeenLastCalledWith('getblocktemplate', [{rules: ['segwit'], mode: 'template'}], {});
		});

		it('is cleanly off once the node is no longer configured', async () => {
			configService.get.mockReturnValue(undefined);
			await serviceLifecycleService.restart(ServiceKind.bitcoin);
			coreService.makeRpcRequest.mockClear();
			expect(bitcoinRpcService.isConfigured()).toBe(false);
			await expect(bitcoinRpcService.getBitcoinBlockCount({strict: true})).rejects.toThrow('No Bitcoin node configured');
			await expect(bitcoinRpcService.getBlockTimestamp(1)).resolves.toBeNull();
			expect(coreService.makeRpcRequest).not.toHaveBeenCalled();
		});
	});

	describe('an unresponsive node', () => {
		it('does not hold up a later restart of another service', async () => {
			jest.useFakeTimers();
			const timeout_spy = jest.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
				const controller = new AbortController();
				setTimeout(() => controller.abort(), ms);
				return controller.signal;
			});
			const warn_spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
			try {
				const config: Record<string, unknown> = {
					'bitcoin.type': BitcoinType.CORE,
					bitcoin: {type: BitcoinType.CORE, host: 'localhost', port: '18443', user: 'user', pass: 'pass'},
				};
				const fetch_with_proxy = jest.fn(
					(_url: string, init: {signal: AbortSignal}) =>
						new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason))),
				);
				const module: TestingModule = await Test.createTestingModule({
					providers: [
						BitcoinRpcService,
						CoreService,
						ServiceLifecycleService,
						{provide: ConfigService, useValue: {get: (key: string) => config[key]}},
						{provide: FetchService, useValue: {fetchWithProxy: fetch_with_proxy}},
					],
				}).compile();
				const lifecycle = module.get(ServiceLifecycleService);
				const lightning_start = jest.fn();
				lifecycle.register(ServiceKind.lightning, {name: 'Lightning', order: 0, start: lightning_start});

				const bitcoin = lifecycle.restart(ServiceKind.bitcoin);
				const lightning = lifecycle.restart(ServiceKind.lightning);
				await jest.advanceTimersByTimeAsync(9_999);
				expect(lightning_start).not.toHaveBeenCalled();
				await jest.advanceTimersByTimeAsync(1);
				await expect(bitcoin).resolves.toBeUndefined();
				await expect(lightning).resolves.toBeUndefined();
				expect(lightning_start).toHaveBeenCalledTimes(1);
				expect(fetch_with_proxy).toHaveBeenCalledTimes(1);
				expect(warn_spy).toHaveBeenCalledWith(expect.stringContaining('timed out after 10000ms'));
			} finally {
				warn_spy.mockRestore();
				timeout_spy.mockRestore();
				jest.useRealTimers();
			}
		});
	});

	it('refuses a strict read when no node is configured, sending nothing', async () => {
		configService.get.mockReturnValue(undefined);
		await bitcoinRpcService.onModuleInit();
		coreService.makeRpcRequest.mockClear();
		await expect(bitcoinRpcService.getBitcoinTxOut('ab', 1, {strict: true})).rejects.toThrow('No Bitcoin node configured');
		await expect(bitcoinRpcService.getBitcoinTxOut('ab', 1)).resolves.toBeUndefined();
		expect(coreService.makeRpcRequest).not.toHaveBeenCalled();
	});
});

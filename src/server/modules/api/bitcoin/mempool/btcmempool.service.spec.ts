/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {BitcoinRpcService} from '#server/modules/bitcoin/rpc/btcrpc.service';
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
/* Local Dependencies */
import {BitcoinMempoolService} from './btcmempool.service.js';
import {OrchardBitcoinMempoolTransaction} from './btcmempool.model.js';

describe('BitcoinMempoolService', () => {
	let bitcoinMempoolService: BitcoinMempoolService;
	let bitcoinRpcService: jest.Mocked<BitcoinRpcService>;
	let errorService: jest.Mocked<ErrorService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				BitcoinMempoolService,
				{provide: BitcoinRpcService, useValue: {getBitcoinMempool: jest.fn()}},
				{provide: ErrorService, useValue: {resolveError: jest.fn()}},
			],
		}).compile();

		bitcoinMempoolService = module.get<BitcoinMempoolService>(BitcoinMempoolService);
		bitcoinRpcService = module.get(BitcoinRpcService);
		errorService = module.get(ErrorService);
	});

	it('should be defined', () => {
		expect(bitcoinMempoolService).toBeDefined();
	});

	const mempool_entry = {
		vsize: 100,
		weight: 400,
		time: 0,
		height: 1,
		descendantcount: 0,
		descendantsize: 0,
		ancestorcount: 0,
		ancestorsize: 0,
		wtxid: 'w',
		fees: {base: 1, modified: 1, ancestor: 1, descendant: 1},
		depends: [],
		spentby: [],
		unbroadcast: false,
	};

	it('returns OrchardBitcoinMempoolTransaction[]', async () => {
		bitcoinRpcService.getBitcoinMempool.mockResolvedValue({txid1: {...mempool_entry, 'bip125-replaceable': false}} as any);
		const result = await bitcoinMempoolService.getBitcoinMempoolTransactions('TAG');
		expect(result[0]).toBeInstanceOf(OrchardBitcoinMempoolTransaction);
		expect(result[0].bip125_replaceable).toBe(false);
	});

	it('maps bip125_replaceable to null when the node omits it (Bitcoin Core 32)', async () => {
		bitcoinRpcService.getBitcoinMempool.mockResolvedValue({txid1: mempool_entry} as any);
		const result = await bitcoinMempoolService.getBitcoinMempoolTransactions('TAG');
		expect(result[0].bip125_replaceable).toBeNull();
	});

	it('wraps errors via resolveError and throws OrchardApiError', async () => {
		bitcoinRpcService.getBitcoinMempool.mockRejectedValue(new Error('boom'));
		errorService.resolveError.mockReturnValue({code: OrchardErrorCode.BitcoinRPCError});
		await expect(bitcoinMempoolService.getBitcoinMempoolTransactions('MY_TAG')).rejects.toBeInstanceOf(OrchardApiError);
		const calls = errorService.resolveError.mock.calls;
		const [, , tag_arg, code_arg] = calls[calls.length - 1];
		expect(tag_arg).toBe('MY_TAG');
		expect(code_arg).toEqual({errord: OrchardErrorCode.BitcoinRPCError});
	});
});

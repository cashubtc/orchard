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
import {OrchardBitcoinMempoolInfo} from './btcmempool.model.js';

describe('BitcoinMempoolService', () => {
	let bitcoinMempoolService: BitcoinMempoolService;
	let bitcoinRpcService: jest.Mocked<BitcoinRpcService>;
	let errorService: jest.Mocked<ErrorService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				BitcoinMempoolService,
				{provide: BitcoinRpcService, useValue: {getBitcoinMempoolInfo: jest.fn()}},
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

	it("returns the mempool's total vbytes from getmempoolinfo", async () => {
		bitcoinRpcService.getBitcoinMempoolInfo.mockResolvedValue({
			size: 67475,
			bytes: 29056888,
			usage: 161904432,
			maxmempool: 300000000,
			mempoolminfee: 0.000001,
			minrelaytxfee: 0.000001,
		});
		const result = await bitcoinMempoolService.getBitcoinMempoolInfo('TAG');
		expect(result).toBeInstanceOf(OrchardBitcoinMempoolInfo);
		expect(result.bytes).toBe(29056888);
	});

	it('wraps errors via resolveError and throws OrchardApiError', async () => {
		bitcoinRpcService.getBitcoinMempoolInfo.mockRejectedValue(new Error('boom'));
		errorService.resolveError.mockReturnValue({code: OrchardErrorCode.BitcoinRPCError});
		await expect(bitcoinMempoolService.getBitcoinMempoolInfo('MY_TAG')).rejects.toBeInstanceOf(OrchardApiError);
		const calls = errorService.resolveError.mock.calls;
		const [, , tag_arg, code_arg] = calls[calls.length - 1];
		expect(tag_arg).toBe('MY_TAG');
		expect(code_arg).toEqual({errord: OrchardErrorCode.BitcoinRPCError});
	});
});

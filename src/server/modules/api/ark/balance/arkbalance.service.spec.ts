/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ArkService} from '#server/modules/ark/ark/ark.service';
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
/* Local Dependencies */
import {ArkBalanceService} from './arkbalance.service.js';

describe('ArkBalanceService', () => {
	let arkBalanceService: ArkBalanceService;
	let arkService: jest.Mocked<ArkService>;
	let errorService: jest.Mocked<ErrorService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ArkBalanceService,
				{provide: ArkService, useValue: {getBalance: jest.fn(), getOnchainBalance: jest.fn()}},
				{provide: ErrorService, useValue: {resolveError: jest.fn()}},
			],
		}).compile();

		arkBalanceService = module.get<ArkBalanceService>(ArkBalanceService);
		arkService = module.get(ArkService);
		errorService = module.get(ErrorService);
	});

	it('should be defined', () => {
		expect(arkBalanceService).toBeDefined();
	});

	it('combines off-chain and on-chain balances', async () => {
		arkService.getBalance.mockResolvedValue({
			spendable_sat: 21000,
			pending_lightning_send_sat: 0,
			claimable_lightning_receive_sat: 0,
			pending_in_round_sat: 0,
			pending_board_sat: 10000,
			pending_exit_sat: null,
		});
		arkService.getOnchainBalance.mockResolvedValue({total_sat: 3000, confirmed_sat: 2000} as any);
		const result = await arkBalanceService.getArkBalance('TAG');
		expect(result.spendable_sat).toBe(21000);
		expect(result.pending_board_sat).toBe(10000);
		expect(result.pending_exit_sat).toBe(0);
		expect(result.onchain_total_sat).toBe(3000);
		expect(result.onchain_confirmed_sat).toBe(2000);
	});

	it('wraps errors via resolveError and throws OrchardApiError', async () => {
		arkService.getBalance.mockRejectedValue(new Error('boom'));
		arkService.getOnchainBalance.mockResolvedValue({} as any);
		errorService.resolveError.mockReturnValue({code: OrchardErrorCode.ArkRpcActionError});
		await expect(arkBalanceService.getArkBalance('TAG')).rejects.toBeInstanceOf(OrchardApiError);
	});
});

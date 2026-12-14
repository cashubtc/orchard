/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ArkService} from '#server/modules/ark/ark/ark.service';
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
/* Local Dependencies */
import {ArkActionService} from './arkaction.service.js';

describe('ArkActionService', () => {
	let arkActionService: ArkActionService;
	let arkService: jest.Mocked<ArkService>;
	let errorService: jest.Mocked<ErrorService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ArkActionService,
				{
					provide: ArkService,
					useValue: {
						createLightningInvoice: jest.fn(),
						payLightning: jest.fn(),
						board: jest.fn(),
						sendOnchain: jest.fn(),
						offboardAll: jest.fn(),
						getOnchainAddress: jest.fn(),
					},
				},
				{provide: ErrorService, useValue: {resolveError: jest.fn((_l, error) => error)}},
			],
		}).compile();

		arkActionService = module.get<ArkActionService>(ArkActionService);
		arkService = module.get(ArkService);
		errorService = module.get(ErrorService);
	});

	it('should be defined', () => {
		expect(arkActionService).toBeDefined();
	});

	it('creates an invoice', async () => {
		arkService.createLightningInvoice.mockResolvedValue({invoice: 'lntbs10u1'});
		const result = await arkActionService.createLightningInvoice('TAG', {amount_sat: 1000, description: 'memo'});
		expect(result.invoice).toBe('lntbs10u1');
		expect(arkService.createLightningInvoice).toHaveBeenCalledWith(1000, 'memo');
	});

	it('rejects a non-positive amount before calling the wallet', async () => {
		await expect(arkActionService.createLightningInvoice('TAG', {amount_sat: 0})).rejects.toBeInstanceOf(OrchardApiError);
		await expect(arkActionService.sendOnchain('TAG', {destination: 'tb1q', amount_sat: -5})).rejects.toBeInstanceOf(OrchardApiError);
		expect(arkService.createLightningInvoice).not.toHaveBeenCalled();
		expect(arkService.sendOnchain).not.toHaveBeenCalled();
		const [, error] = errorService.resolveError.mock.calls[0];
		expect(error).toMatchObject({code: OrchardErrorCode.ArkRpcActionError});
	});

	it('pays with a trimmed destination and optional amount', async () => {
		arkService.payLightning.mockResolvedValue({message: 'paid', payment_hash: 'abc'});
		const result = await arkActionService.payLightning('TAG', {destination: '  lntbs1  '});
		expect(arkService.payLightning).toHaveBeenCalledWith('lntbs1', undefined);
		expect(result).toMatchObject({message: 'paid', payment_hash: 'abc'});
	});

	it('boards all when no amount is given and returns the funding txid', async () => {
		arkService.board.mockResolvedValue({amount_sat: 50000, movement_id: 7, funding_tx: {txid: 'f00d', tx: ''}, vtxos: []});
		const result = await arkActionService.board('TAG', {});
		expect(arkService.board).toHaveBeenCalledWith(undefined);
		expect(result).toMatchObject({amount_sat: 50000, movement_id: 7, funding_txid: 'f00d'});
	});

	it('offboards to the wallet when the address is blank', async () => {
		arkService.offboardAll.mockResolvedValue({offboard_txid: 'beef'});
		const result = await arkActionService.offboardAll('TAG', {address: '  '});
		expect(arkService.offboardAll).toHaveBeenCalledWith(undefined);
		expect(result.txid).toBe('beef');
	});
});

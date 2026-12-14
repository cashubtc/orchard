/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {BarkService} from '#server/modules/ark/bark/bark.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
/* Local Dependencies */
import {ArkService} from './ark.service.js';

describe('ArkService', () => {
	let arkService: ArkService;
	let configService: jest.Mocked<ConfigService>;
	let barkService: jest.Mocked<BarkService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ArkService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: BarkService, useValue: {initialize: jest.fn(), request: jest.fn()}},
			],
		}).compile();

		arkService = module.get<ArkService>(ArkService);
		configService = module.get(ConfigService);
		barkService = module.get(BarkService);
	});

	const enableBark = () => {
		configService.get.mockReturnValue('bark' as any);
		arkService.onModuleInit();
	};

	it('should be defined', () => {
		expect(arkService).toBeDefined();
	});

	it('initializes the bark client when ARK_TYPE=bark', () => {
		enableBark();
		expect(barkService.initialize).toHaveBeenCalled();
	});

	it('rejects calls when ARK_TYPE is not configured', async () => {
		configService.get.mockReturnValue(undefined as any);
		arkService.onModuleInit();
		await expect(arkService.getBalance()).rejects.toMatchObject({code: OrchardErrorCode.ArkRpcConnectionError});
	});

	it('maps each operation to its barkd endpoint', async () => {
		enableBark();
		barkService.request.mockResolvedValue({} as any);

		await arkService.getInfo();
		await arkService.getMovements();
		await arkService.getVtxos(true);
		await arkService.createLightningInvoice(1000, 'memo');
		await arkService.payLightning('lntbs1', undefined);
		await arkService.board();
		await arkService.board(20000);
		await arkService.sendOnchain('tb1q', 5000);
		await arkService.offboardAll();

		expect(barkService.request.mock.calls).toEqual([
			['GET', '/wallet/ark-info'],
			['GET', '/history'],
			['GET', '/wallet/vtxos?all=true'],
			['POST', '/lightning/receives/invoice', {amount_sat: 1000, description: 'memo'}],
			['POST', '/lightning/pay', {destination: 'lntbs1', amount_sat: null}],
			['POST', '/boards/board-all', {}],
			['POST', '/boards/board-amount', {amount_sat: 20000}],
			['POST', '/wallet/send-onchain', {destination: 'tb1q', amount_sat: 5000}],
			['POST', '/wallet/offboard/all', {address: null}],
		]);
	});
});

/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ArkService} from '#server/modules/ark/ark/ark.service';
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
/* Local Dependencies */
import {ArkInfoService} from './arkinfo.service.js';
import {OrchardArkInfo} from './arkinfo.model.js';

describe('ArkInfoService', () => {
	let arkInfoService: ArkInfoService;
	let arkService: jest.Mocked<ArkService>;
	let errorService: jest.Mocked<ErrorService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ArkInfoService,
				{provide: ArkService, useValue: {getInfo: jest.fn()}},
				{provide: ErrorService, useValue: {resolveError: jest.fn()}},
			],
		}).compile();

		arkInfoService = module.get<ArkInfoService>(ArkInfoService);
		arkService = module.get(ArkService);
		errorService = module.get(ErrorService);
	});

	it('should be defined', () => {
		expect(arkInfoService).toBeDefined();
	});

	it('returns OrchardArkInfo on success', async () => {
		arkService.getInfo.mockResolvedValue({network: 'signet', round_interval: '5m', vtxo_expiry_delta: 144} as any);
		const result = await arkInfoService.getArkInfo('TAG');
		expect(result).toBeInstanceOf(OrchardArkInfo);
		expect(result.network).toBe('signet');
	});

	it('wraps errors via resolveError and throws OrchardApiError', async () => {
		arkService.getInfo.mockRejectedValue(new Error('boom'));
		errorService.resolveError.mockReturnValue({code: OrchardErrorCode.ArkRpcActionError});
		await expect(arkInfoService.getArkInfo('MY_TAG')).rejects.toBeInstanceOf(OrchardApiError);
		const [, , tag_arg, code_arg] = errorService.resolveError.mock.calls[0];
		expect(tag_arg).toBe('MY_TAG');
		expect(code_arg).toEqual({errord: OrchardErrorCode.ArkRpcActionError});
	});
});

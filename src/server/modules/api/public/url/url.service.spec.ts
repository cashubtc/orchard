/* Core Dependencies */
import {promises as dns} from 'dns';
import {Test, TestingModule} from '@nestjs/testing';
import {ConfigService} from '@nestjs/config';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
/* Local Dependencies */
import {PublicUrlService} from './url.service.js';
import {OrchardPublicUrl} from './url.model.js';

describe('PublicUrlService', () => {
	let publicUrlService: PublicUrlService;
	let fetchService: jest.Mocked<FetchService>;
	let configService: jest.Mocked<ConfigService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				PublicUrlService,
				{provide: ConfigService, useValue: {get: jest.fn().mockReturnValue(null)}},
				{provide: FetchService, useValue: {fetchPublic: jest.fn()}},
			],
		}).compile();

		publicUrlService = module.get<PublicUrlService>(PublicUrlService);
		fetchService = module.get(FetchService);
		configService = module.get(ConfigService);
	});

	afterEach(() => jest.restoreAllMocks());

	it('should be defined', () => {
		expect(publicUrlService).toBeDefined();
	});

	it('returns OrchardPublicUrl[] with has_data=true when JSON parses', async () => {
		const response = {url: 'https://e/x', status: 200, json: async () => ({})} as any;
		fetchService.fetchPublic.mockResolvedValue(response);
		const result = await publicUrlService.getUrlsData(['https://e/x']);
		expect(result[0]).toBeInstanceOf(OrchardPublicUrl);
		expect(result[0].has_data).toBe(true);
		expect(result[0].status).toBe(200);
		expect(fetchService.fetchPublic).toHaveBeenCalledWith(
			'https://e/x',
			expect.objectContaining({signal: expect.any(AbortSignal), size: 1024 * 1024}),
		);
	});

	it('refuses a private address before fetching', async () => {
		const result = await publicUrlService.getUrlsData(['http://[::1]:3322/']);
		expect(result[0].status).toBe(null);
		expect(result[0].ip_address).toBe(null);
		expect(fetchService.fetchPublic).not.toHaveBeenCalled();
	});

	it('resolves nothing locally through Tor, leaving the checks to fetchPublic', async () => {
		configService.get.mockReturnValue('socks5h://127.0.0.1:9050');
		const lookup = jest.spyOn(dns, 'lookup');
		fetchService.fetchPublic.mockResolvedValue({status: 200, json: async () => ({})} as any);
		const result = await publicUrlService.getUrlsData(['https://mint.example/v1/info']);
		expect(lookup).not.toHaveBeenCalled();
		expect(result[0].status).toBe(200);
		expect(result[0].ip_address).toBe(null);
		expect(fetchService.fetchPublic).toHaveBeenCalledWith('https://mint.example/v1/info', expect.anything());
	});

	it('handles network errors and returns defaults', async () => {
		fetchService.fetchPublic.mockRejectedValue(new Error('boom'));
		const warn = jest.spyOn(publicUrlService['logger'], 'warn').mockImplementation(() => undefined);
		const result = await publicUrlService.getUrlsData(['https://bad/x']);
		expect(warn).toHaveBeenCalledWith('URL check failed for https://bad/x: boom');
		expect(result[0]).toBeInstanceOf(OrchardPublicUrl);
		expect(result[0].status).toBe(null);
		expect(result[0].has_data).toBe(false);
	});
});

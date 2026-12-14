/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
import {mkdtempSync, writeFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
/* Local Dependencies */
import {BarkService} from './bark.service.js';

describe('BarkService', () => {
	let barkService: BarkService;
	let configService: jest.Mocked<ConfigService>;
	let fetchService: jest.Mocked<FetchService>;

	const configure = (values: Record<string, string | undefined>) =>
		configService.get.mockImplementation((key: string) => values[key] as any);
	const respond = (status: number, body: string) =>
		fetchService.fetchWithProxy.mockResolvedValue({
			status,
			ok: status >= 200 && status < 300,
			text: jest.fn().mockResolvedValue(body),
		} as any);

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				BarkService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: FetchService, useValue: {fetchWithProxy: jest.fn()}},
			],
		}).compile();

		barkService = module.get<BarkService>(BarkService);
		configService = module.get(ConfigService);
		fetchService = module.get(FetchService);
	});

	it('should be defined', () => {
		expect(barkService).toBeDefined();
	});

	it('sends the bearer token to the v1 API and decodes JSON', async () => {
		configure({'ark.api': 'http://127.0.0.1:3010/', 'ark.token': 'tok'});
		respond(200, '{"spendable_sat":5}');
		barkService.initialize();

		const result = await barkService.request<{spendable_sat: number}>('GET', '/wallet/balance');

		expect(result.spendable_sat).toBe(5);
		const [url, options] = fetchService.fetchWithProxy.mock.calls[0];
		expect(url).toBe('http://127.0.0.1:3010/api/v1/wallet/balance');
		expect(options.headers.Authorization).toBe('Bearer tok');
		expect(options.body).toBeUndefined();
	});

	it('reads the token from ARK_TOKEN_FILE', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'orchard-bark-'));
		const token_file = join(dir, 'token');
		writeFileSync(token_file, 'from-file\n');
		configure({'ark.api': 'http://127.0.0.1:3010', 'ark.token_file': token_file});
		respond(200, '{}');
		barkService.initialize();

		await barkService.request('POST', '/onchain/addresses/next', {});

		const [, options] = fetchService.fetchWithProxy.mock.calls[0];
		expect(options.headers.Authorization).toBe('Bearer from-file');
		expect(options.headers['Content-Type']).toBe('application/json');
	});

	it('maps 401 to ArkAuthError', async () => {
		configure({'ark.api': 'http://127.0.0.1:3010', 'ark.token': 'wrong'});
		respond(401, '');
		barkService.initialize();

		await expect(barkService.request('GET', '/wallet/balance')).rejects.toMatchObject({code: OrchardErrorCode.ArkAuthError});
	});

	it("passes barkd's error message through as details", async () => {
		configure({'ark.api': 'http://127.0.0.1:3010', 'ark.token': 'tok'});
		respond(400, '{"message":"argument is not a valid BOLT-11 invoice"}');
		barkService.initialize();

		await expect(barkService.request('POST', '/lightning/pay', {destination: 'x'})).rejects.toEqual({
			code: OrchardErrorCode.ArkRpcActionError,
			details: 'argument is not a valid BOLT-11 invoice',
		});
	});

	it('maps an unreachable API to ArkRpcConnectionError', async () => {
		configure({'ark.api': 'http://127.0.0.1:3010', 'ark.token': 'tok'});
		fetchService.fetchWithProxy.mockRejectedValue(new Error('ECONNREFUSED'));
		barkService.initialize();

		const error = (await barkService.request('GET', '/wallet/balance').catch((e: unknown) => e)) as {details: string};
		expect(error).toMatchObject({code: OrchardErrorCode.ArkRpcConnectionError});
		expect(error.details).not.toContain('127.0.0.1');
	});

	it('refuses to run without ARK_API', async () => {
		configure({});
		barkService.initialize();

		await expect(barkService.request('GET', '/wallet/balance')).rejects.toMatchObject({code: OrchardErrorCode.ArkRpcConnectionError});
		expect(fetchService.fetchWithProxy).not.toHaveBeenCalled();
	});
});

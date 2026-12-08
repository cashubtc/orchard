/* Core Dependencies */
import {promises as dns} from 'dns';
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import {HttpResponseError, MintOperationError, RateLimitError} from '@cashu/cashu-ts';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
/* Native Dependencies */
import {CashuWalletUnsentError} from '#server/modules/cashu/wallet/classes/cashu-wallet-unsent-error.class';
/* Local Dependencies */
import {CashuWalletMintTransportService} from './cashuwalletminttransport.service.js';

describe('CashuWalletMintTransportService', () => {
	let service: CashuWalletMintTransportService;

	const response = (body: any, status = 200, headers: Record<string, string> = {}) => ({
		ok: status >= 200 && status < 300,
		status,
		text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
		headers: {get: (name: string) => headers[name] ?? null},
	});
	const fetch_service = {fetchWithProxy: jest.fn()};
	const config_service = {get: jest.fn()};

	beforeEach(async () => {
		jest.clearAllMocks();
		config_service.get.mockReset();

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CashuWalletMintTransportService,
				{provide: ConfigService, useValue: config_service},
				{provide: FetchService, useValue: fetch_service},
			],
		}).compile();

		service = module.get<CashuWalletMintTransportService>(CashuWalletMintTransportService);
	});

	it('aborts a mint that never answers once the request timeout passes', async () => {
		const aborted = () => Object.assign(new Error('The operation was aborted.'), {name: 'AbortError'});
		fetch_service.fetchWithProxy.mockImplementation(
			(_url: string, {signal}: any) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(aborted()))),
		);
		await expect(service.request({endpoint: 'https://203.0.113.12/v1/info', requestTimeout: 20})).rejects.toThrow(
			'https://203.0.113.12/v1/info: timed out after 20ms',
		);
	});

	it('gives a melt a minute to pay, keeping every other call, melt quotes included, to the usual timeout', async () => {
		const timeout = jest.spyOn(AbortSignal, 'timeout');
		fetch_service.fetchWithProxy.mockResolvedValue(response({state: 'PAID'}));
		for (const path of ['/cashu/v1/melt/bolt11', '/v1/melt/quote/bolt11', '/v1/swap']) {
			await service.request({endpoint: `https://203.0.113.12${path}`});
		}
		expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([60_000, 10_000, 10_000]);
		timeout.mockRestore();
	});

	it.each([
		['a NUT error', response({code: 20003, detail: 'Minting is disabled'}, 400), MintOperationError],
		['rate limiting', response('', 429, {'Retry-After': '5'}), RateLimitError],
		['any other HTTP error', response('', 502), HttpResponseError],
	])('keeps the cashu-ts error contract for %s', async (_label, reply, type) => {
		fetch_service.fetchWithProxy.mockResolvedValue(reply);
		await expect(service.request({endpoint: 'https://203.0.113.12/v1/info'})).rejects.toBeInstanceOf(type);
	});

	it.each([
		['seconds', '5', 5_000],
		['an HTTP date already past', 'Wed, 21 Oct 2015 07:28:00 GMT', 0],
		['anything else', 'soon', undefined],
	])('reads a Retry-After header given as %s', async (_label, header, retry_after_ms) => {
		fetch_service.fetchWithProxy.mockResolvedValue(response('', 429, {'Retry-After': header}));
		await expect(service.request({endpoint: 'https://203.0.113.12/v1/info'})).rejects.toMatchObject({retryAfterMs: retry_after_ms});
	});

	it('holds off a mint that rate limited Orchard, without touching other mints', async () => {
		fetch_service.fetchWithProxy.mockResolvedValueOnce(response({detail: 'Rate limit exceeded.'}, 429));
		await expect(service.request({endpoint: 'https://203.0.113.12/v1/swap'})).rejects.toBeInstanceOf(RateLimitError);
		const held_back = service.request({endpoint: 'https://203.0.113.12/v1/info'});
		await expect(held_back).rejects.toBeInstanceOf(CashuWalletUnsentError);
		await expect(held_back).rejects.toThrow('https://203.0.113.12/v1/info: too many requests; try again shortly');
		expect(fetch_service.fetchWithProxy).toHaveBeenCalledTimes(1);

		fetch_service.fetchWithProxy.mockResolvedValueOnce(response({name: 'Cedar Mint'}));
		await expect(service.request({endpoint: 'https://203.0.113.13/v1/info'})).resolves.toEqual({name: 'Cedar Mint'});
	});

	it('refuses an onion mint on the guarded transport without the Tor proxy, sending nothing', async () => {
		await expect(service.guardedRequest(true)({endpoint: 'http://abcdefghijklmnop.onion/v1/info'})).rejects.toBeInstanceOf(
			CashuWalletUnsentError,
		);
		expect(fetch_service.fetchWithProxy).not.toHaveBeenCalled();
	});

	it('re-checks the address on every request, reaching a local mint only when local addresses are allowed', async () => {
		fetch_service.fetchWithProxy.mockResolvedValue(response({name: 'LAN Mint'}));
		const endpoint = 'http://192.168.1.20:3338/v1/info';
		await expect(service.guardedRequest(false)({endpoint})).rejects.toThrow(
			`${endpoint}: Blocked: IP '192.168.1.20' is in a private/reserved range; only an admin can add mints on local addresses`,
		);
		expect(fetch_service.fetchWithProxy).not.toHaveBeenCalled();
		await expect(service.guardedRequest(true)({endpoint})).resolves.toEqual({name: 'LAN Mint'});
		expect(fetch_service.fetchWithProxy).toHaveBeenLastCalledWith(endpoint, expect.anything(), false);
	});

	it("dials a user's mint only at public addresses, checked on the address it connects to", async () => {
		fetch_service.fetchWithProxy.mockResolvedValue(response({name: 'Cedar Mint'}));
		const endpoint = 'https://203.0.113.13/v1/info';
		await expect(service.guardedRequest(false)({endpoint})).resolves.toEqual({name: 'Cedar Mint'});
		expect(fetch_service.fetchWithProxy).toHaveBeenLastCalledWith(endpoint, expect.anything(), true);
	});

	it('resolves no mint host outside Tor, still refusing a local mint', async () => {
		config_service.get.mockReturnValue('socks://127.0.0.1:9050');
		const resolve = jest.spyOn(dns, 'resolve4');
		fetch_service.fetchWithProxy.mockResolvedValue(response({name: 'Cedar Mint'}));
		await expect(service.guardedRequest(false)({endpoint: 'https://mint.cedar.example/v1/info'})).resolves.toEqual({
			name: 'Cedar Mint',
		});
		await expect(service.guardedRequest(false)({endpoint: 'http://nutshell:3338/v1/info'})).rejects.toThrow('local address');
		expect(resolve).not.toHaveBeenCalled();
		resolve.mockRestore();
	});

	it('refuses to follow a redirect, saying where it points', async () => {
		fetch_service.fetchWithProxy.mockResolvedValue(response('', 301, {location: '/v2/info'}));
		await expect(service.request({endpoint: 'http://203.0.113.12/v1/info'})).rejects.toMatchObject({
			message: 'http://203.0.113.12/v1/info: redirects to http://203.0.113.12/v2/info',
			location: 'http://203.0.113.12/v2/info',
		});
	});
});

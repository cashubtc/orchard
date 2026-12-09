/* Core Dependencies */
import {createServer} from 'http';
import {once} from 'events';
import {promises as dns} from 'dns';
import type {AddressInfo} from 'net';
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import {SocksProxyAgent} from 'socks-proxy-agent';
/* Local Dependencies */
import {FetchService} from './fetch.service.js';

describe('FetchService', () => {
	let fetchService: FetchService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [FetchService, {provide: ConfigService, useValue: {get: jest.fn()}}],
		}).compile();

		fetchService = module.get<FetchService>(FetchService);
	});

	it('should be defined', () => {
		expect(fetchService).toBeDefined();
	});

	it('should initialize without proxy when config is not set', async () => {
		expect(fetchService['agent']).toBeNull();
		expect(fetchService.agentFor('wss://mint.example/v1/ws')).toBeUndefined();
	});

	it('should initialize with Tor proxy when configured, skipping it for local addresses', async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [FetchService, {provide: ConfigService, useValue: {get: jest.fn().mockReturnValue('socks5h://127.0.0.1:9050')}}],
		}).compile();
		const service_with_proxy = module.get<FetchService>(FetchService);
		expect(service_with_proxy['agent']).toBeDefined();
		expect(service_with_proxy['agent']).toBeInstanceOf(SocksProxyAgent);
		expect(service_with_proxy.agentFor('wss://mint.example/v1/ws')).toBeInstanceOf(SocksProxyAgent);
		expect(service_with_proxy.agentFor('ws://nutshell:3338/v1/ws')).toBeUndefined();
	});

	it.each([
		['socks5://127.0.0.1:9050', 5],
		['socks4://127.0.0.1:9050', 4],
	])('resolves hostnames through Tor when configured as %s', async (proxy, type) => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [FetchService, {provide: ConfigService, useValue: {get: jest.fn().mockReturnValue(proxy)}}],
		}).compile();
		const agent = module.get<FetchService>(FetchService)['agent']!;
		expect(agent.shouldLookup).toBe(false);
		expect(agent.proxy.type).toBe(type);
	});

	it('dials only public addresses when asked, checking the address it connects to', async () => {
		const server = createServer((_request, response) => response.end('ok')).listen(0);
		await once(server, 'listening');
		const url = `http://localhost:${(server.address() as AddressInfo).port}/`;
		try {
			await expect(fetchService.fetchWithProxy(url, {}, true)).rejects.toThrow(
				"Blocked: 'localhost' resolves to private/reserved IP",
			);
			await expect(fetchService.fetchWithProxy(url.replace('http:', 'https:'), {}, true)).rejects.toThrow('Blocked');
			expect(await (await fetchService.fetchWithProxy(url)).text()).toBe('ok');
		} finally {
			server.close();
		}
	});

	describe('fetchPublic', () => {
		afterEach(() => jest.restoreAllMocks());

		/** A response stub with a status, a drainable body and, for redirects, a location */
		function fakeResponse(status: number, location: string | null = null): any {
			return {status, body: {resume: jest.fn()}, headers: {get: (name: string) => (name === 'location' ? location : null)}};
		}

		it('follows a redirect to another public address as a plain GET, draining the redirect', async () => {
			const redirect = fakeResponse(302, 'https://203.0.113.11/next');
			const fetch_spy = jest
				.spyOn(fetchService, 'fetchWithProxy')
				.mockResolvedValueOnce(redirect)
				.mockResolvedValueOnce(fakeResponse(200));
			const options = {size: 10, method: 'POST', headers: {authorization: 'secret'}} as any;
			const response = await fetchService.fetchPublic('https://203.0.113.10/', options);
			expect(response.status).toBe(200);
			expect(redirect.body.resume).toHaveBeenCalled();
			expect(fetch_spy).toHaveBeenLastCalledWith('https://203.0.113.11/next', {size: 10, redirect: 'manual'}, true);
		});

		it('refuses a redirect to a private address', async () => {
			const fetch_spy = jest.spyOn(fetchService, 'fetchWithProxy').mockResolvedValueOnce(fakeResponse(302, 'http://127.0.0.1:3322/'));
			await expect(fetchService.fetchPublic('https://203.0.113.10/')).rejects.toThrow('private/reserved');
			expect(fetch_spy).toHaveBeenCalledTimes(1);
		});

		it('refuses a host that does not resolve', async () => {
			jest.spyOn(dns, 'lookup').mockRejectedValue(new Error('ENOTFOUND'));
			const fetch_spy = jest.spyOn(fetchService, 'fetchWithProxy');
			await expect(fetchService.fetchPublic('https://typo.example/')).rejects.toThrow('Could not resolve host typo.example');
			expect(fetch_spy).not.toHaveBeenCalled();
		});

		it('stops following redirects at the limit', async () => {
			const fetch_spy = jest.spyOn(fetchService, 'fetchWithProxy').mockResolvedValue(fakeResponse(302, 'https://203.0.113.10/'));
			const response = await fetchService.fetchPublic('https://203.0.113.10/');
			expect(response.status).toBe(302);
			expect(fetch_spy).toHaveBeenCalledTimes(4);
		});
	});
});

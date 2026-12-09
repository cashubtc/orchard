/* Core Dependencies */
import {createServer} from 'http';
import {once} from 'events';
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
});

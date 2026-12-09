/* Core Dependencies */
import {promises as dns} from 'dns';
import * as net from 'net';
import {Test, TestingModule} from '@nestjs/testing';
import {ConfigService} from '@nestjs/config';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {lookupPublic} from '#server/modules/fetch/network-guard';
/* Local Dependencies */
import {PublicPortService} from './port.service.js';
import {OrchardPublicPort} from './port.model.js';

describe('PublicPortService', () => {
	let service: PublicPortService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [PublicPortService, {provide: ConfigService, useValue: {get: jest.fn().mockReturnValue(null)}}],
		}).compile();

		service = module.get<PublicPortService>(PublicPortService);
	});

	afterEach(() => jest.restoreAllMocks());

	it('should be defined', () => {
		expect(service).toBeDefined();
	});

	it('blocks numeric loopback forms, resolved as a socket would', async () => {
		const result = await service.getPortsData([{host: '127.1', port: 3322}]);
		expect(result[0].reachable).toBe(false);
		expect(result[0].error).toContain('private/reserved');
	});

	it('refuses a host that does not resolve without connecting', async () => {
		jest.spyOn(dns, 'lookup').mockRejectedValue(new Error('ENOTFOUND'));
		const connect = jest.spyOn(net.Socket.prototype, 'connect');
		const result = await service.getPortsData([{host: 'typo.example', port: 9735}]);
		expect(result[0].reachable).toBe(false);
		expect(result[0].error).toBe('Could not resolve host');
		expect(connect).not.toHaveBeenCalled();
	});

	it('dials by hostname through the public-only lookup, keeping the address-family fallback', async () => {
		jest.spyOn(dns, 'lookup').mockResolvedValue([{address: '203.0.113.7', family: 4}] as any);
		const connect = jest.spyOn(net.Socket.prototype, 'connect').mockImplementation(function (this: net.Socket) {
			this.emit('connect');
			return this;
		} as never);
		const result = await service.getPortsData([{host: 'node.example', port: 9735}]);
		expect(connect).toHaveBeenCalledWith({port: 9735, host: 'node.example', lookup: lookupPublic});
		expect(result[0].host).toBe('node.example');
		expect(result[0].reachable).toBe(true);
	});

	it('refuses a host that resolves to a private address when it connects', async () => {
		jest.spyOn(dns, 'lookup').mockResolvedValue([{address: '203.0.113.7', family: 4}] as any);
		const result = await service.getPortsData([{host: 'localhost', port: 9735}]);
		expect(result[0].reachable).toBe(false);
		expect(result[0].error).toContain("Blocked: 'localhost' resolves to private/reserved IP");
	});

	it('blocks private IPs (SSRF protection)', async () => {
		const result = await service.getPortsData([{host: '127.0.0.1', port: 99999}]);

		expect(result).toHaveLength(1);
		expect(result[0]).toBeInstanceOf(OrchardPublicPort);
		expect(result[0].host).toBe('127.0.0.1');
		expect(result[0].reachable).toBe(false);
		expect(result[0].error).toContain('private/reserved');
	});

	it('returns unreachable for .onion without proxy configured', async () => {
		const result = await service.getPortsData([{host: 'test.onion', port: 80}]);

		expect(result).toHaveLength(1);
		expect(result[0].reachable).toBe(false);
		expect(result[0].error).toBe('No Tor proxy configured');
	});
});

/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {BitcoinRpcService} from '#server/modules/bitcoin/rpc/btcrpc.service';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Native Dependencies */
import {LndService} from '#server/modules/lightning/lnd/lnd.service';
import {ClnService} from '#server/modules/lightning/cln/cln.service';
/* Local Dependencies */
import {LightningService} from './lightning.service.js';
import {OrchardErrorCode} from '#server/modules/error/error.types';

describe('LightningService', () => {
	let lightningService: LightningService;
	let configService: jest.Mocked<ConfigService>;
	let lndService: jest.Mocked<LndService>;
	let clnService: jest.Mocked<ClnService>;
	let serviceLifecycleService: ServiceLifecycleService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				LightningService,
				ServiceLifecycleService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: BitcoinRpcService, useValue: {getBitcoinBlockchainInfo: jest.fn()}},
				{provide: LndService, useValue: {initializeLightningClient: jest.fn(), mapLndRequest: jest.fn()}},
				{
					provide: ClnService,
					useValue: {
						initializeLightningClient: jest.fn(),
						mapClnInfo: jest.fn(),
						mapClnChannelBalance: jest.fn(),
						mapClnRequest: jest.fn(),
					},
				},
			],
		}).compile();

		lightningService = module.get<LightningService>(LightningService);
		configService = module.get(ConfigService);
		lndService = module.get(LndService);
		clnService = module.get(ClnService);
		serviceLifecycleService = module.get(ServiceLifecycleService);
	});

	it('should be defined', () => {
		expect(lightningService).toBeDefined();
	});

	describe('restart', () => {
		/** A client that answers GetInfo/Getinfo with its own name and records channel closes */
		function fakeClient(name: string) {
			const close = jest.fn();
			const reply = jest.fn((_req: any, cb: any) => cb(null, {version: name}));
			return {GetInfo: reply, Getinfo: reply, getChannel: () => ({close}), close};
		}

		beforeEach(() => {
			(clnService.mapClnInfo as jest.Mock).mockImplementation(async (info: any) => info);
		});

		it('switches lnd to cln, closing the lnd channel it owned', async () => {
			const lnd_client = fakeClient('lnd');
			const cln_client = fakeClient('cln');
			(lndService.initializeLightningClient as jest.Mock).mockReturnValue(lnd_client);
			(clnService.initializeLightningClient as jest.Mock).mockReturnValue(cln_client);
			configService.get.mockReturnValue('lnd');
			await lightningService.onModuleInit();
			configService.get.mockReturnValue('cln');
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(lnd_client.close).toHaveBeenCalledTimes(1);
			await expect(lightningService.getLightningInfo()).resolves.toEqual({version: 'cln'});
		});

		it('switches cln to lnd, leaving the shared cln channel to ClnService', async () => {
			const lnd_client = fakeClient('lnd');
			const cln_client = fakeClient('cln');
			(lndService.initializeLightningClient as jest.Mock).mockReturnValue(lnd_client);
			(clnService.initializeLightningClient as jest.Mock).mockReturnValue(cln_client);
			configService.get.mockReturnValue('cln');
			await lightningService.onModuleInit();
			configService.get.mockReturnValue('lnd');
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(cln_client.close).not.toHaveBeenCalled();
			await expect(lightningService.getLightningInfo()).resolves.toEqual({version: 'lnd'});
		});

		it('leaves one open client across repeated restarts', async () => {
			const clients = [fakeClient('a'), fakeClient('b'), fakeClient('c')];
			clients.forEach((client) => (lndService.initializeLightningClient as jest.Mock).mockReturnValueOnce(client));
			configService.get.mockReturnValue('lnd');
			await lightningService.onModuleInit();
			await serviceLifecycleService.restart(ServiceKind.lightning);
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(clients.map((client) => client.close.mock.calls.length)).toEqual([1, 1, 0]);
			await expect(lightningService.getLightningInfo()).resolves.toEqual({version: 'c'});
		});

		it('is cleanly off once lightning is no longer configured', async () => {
			const lnd_client = fakeClient('lnd');
			(lndService.initializeLightningClient as jest.Mock).mockReturnValue(lnd_client);
			configService.get.mockReturnValue('lnd');
			await lightningService.onModuleInit();
			configService.get.mockReturnValue(undefined);
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(lnd_client.close).toHaveBeenCalledTimes(1);
			expect(lightningService.isConfigured()).toBe(false);
			await expect(lightningService.getLightningInfo()).resolves.toBeUndefined();
		});
	});

	it('throws connection error when no client initialized', async () => {
		configService.get.mockReturnValueOnce('lnd');
		await lightningService.onModuleInit();
		await expect(lightningService.getLightningInfo()).rejects.toBe(OrchardErrorCode.LightningRpcConnectionError);
	});

	it('delegates to LND when type is lnd', async () => {
		const client = {
			GetInfo: jest.fn((req: any, cb: any) => cb(null, {version: 'v'})),
			DecodePayReq: jest.fn((req: any, cb: any) => cb(null, {valid: true})),
		};
		(lndService.initializeLightningClient as jest.Mock).mockReturnValue(client);
		configService.get.mockReturnValue('lnd');
		await lightningService.onModuleInit();
		await expect(lightningService.getLightningInfo()).resolves.toEqual({version: 'v'});
		(lndService.mapLndRequest as jest.Mock).mockReturnValue({valid: true});
		const decoded = await lightningService.getLightningRequest('bolt11');
		expect(decoded).toEqual({valid: true});
	});

	it('delegates to CLN and maps responses', async () => {
		const client = {
			Getinfo: jest.fn((req: any, cb: any) => cb(null, {id: 'aa'})),
			ListFunds: jest.fn((req: any, cb: any) => cb(null, {channels: []})),
			ListPeerChannels: jest.fn((req: any, cb: any) => cb(null, {channels: []})),
			Decode: jest.fn((req: any, cb: any) => cb(null, {valid: true})),
		};
		(clnService.initializeLightningClient as jest.Mock).mockReturnValue(client);
		(clnService.mapClnInfo as jest.Mock).mockResolvedValue({version: 'v2'});
		(clnService.mapClnChannelBalance as jest.Mock).mockResolvedValue({balance: '0'});
		(clnService.mapClnRequest as jest.Mock).mockReturnValue({valid: true});
		configService.get.mockReturnValue('cln');
		await lightningService.onModuleInit();
		await expect(lightningService.getLightningInfo()).resolves.toEqual({version: 'v2'});
		await expect(lightningService.getLightningChannelBalance()).resolves.toEqual({balance: '0'});
		await expect(lightningService.getLightningRequest('str')).resolves.toEqual({valid: true});
	});

	it('maps UNAVAILABLE error to connection code', async () => {
		const client = {GetInfo: jest.fn((req: any, cb: any) => cb(new Error('14 UNAVAILABLE'), null))};
		(lndService.initializeLightningClient as jest.Mock).mockReturnValue(client);
		configService.get.mockReturnValue('lnd');
		await lightningService.onModuleInit();
		await expect(lightningService.getLightningInfo()).rejects.toBe(OrchardErrorCode.LightningRpcConnectionError);
	});

	it('unsupported method rejects with support error', async () => {
		const client = {} as any;
		(lndService.initializeLightningClient as jest.Mock).mockReturnValue(client);
		configService.get.mockReturnValue('lnd');
		await lightningService.onModuleInit();
		await expect(lightningService.getLightningChannelBalance()).rejects.toBe(OrchardErrorCode.LightningSupportError);
	});
});

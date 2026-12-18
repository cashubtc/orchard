/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Native Dependencies */
import {LndService} from '#server/modules/lightning/lnd/lnd.service';
import {ClnService} from '#server/modules/lightning/cln/cln.service';
/* Local Dependencies */
import {LightningWalletKitService} from './lnwalletkit.service.js';
import {OrchardErrorCode} from '#server/modules/error/error.types';

describe('LightningWalletKitService', () => {
	let lightningWalletKitService: LightningWalletKitService;
	let configService: jest.Mocked<ConfigService>;
	let lndService: jest.Mocked<LndService>;
	let clnService: jest.Mocked<ClnService>;
	let serviceLifecycleService: ServiceLifecycleService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				LightningWalletKitService,
				ServiceLifecycleService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: LndService, useValue: {initializeWalletKitClient: jest.fn()}},
				{provide: ClnService, useValue: {initializeWalletKitClient: jest.fn(), mapClnAddresses: jest.fn()}},
			],
		}).compile();

		lightningWalletKitService = module.get<LightningWalletKitService>(LightningWalletKitService);
		configService = module.get(ConfigService);
		lndService = module.get(LndService);
		clnService = module.get(ClnService);
		serviceLifecycleService = module.get(ServiceLifecycleService);
	});

	it('should be defined', () => {
		expect(lightningWalletKitService).toBeDefined();
	});

	describe('restart', () => {
		/** A client that answers ListAddresses with its own name and records channel closes */
		function fakeClient(name: string) {
			const close = jest.fn();
			return {ListAddresses: jest.fn((_req: any, cb: any) => cb(null, {name})), getChannel: () => ({close}), close};
		}

		it('switches lnd to cln and back, closing only the lnd channels it owned', async () => {
			const lnd_first = fakeClient('lnd-1');
			const lnd_second = fakeClient('lnd-2');
			const cln_client = fakeClient('cln');
			(lndService.initializeWalletKitClient as jest.Mock).mockReturnValueOnce(lnd_first).mockReturnValueOnce(lnd_second);
			(clnService.initializeWalletKitClient as jest.Mock).mockReturnValue(cln_client);
			configService.get.mockReturnValue('lnd');
			await lightningWalletKitService.onModuleInit();
			configService.get.mockReturnValue('cln');
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(lnd_first.close).toHaveBeenCalledTimes(1);
			configService.get.mockReturnValue('lnd');
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(cln_client.close).not.toHaveBeenCalled();
			expect(lnd_second.close).not.toHaveBeenCalled();
			await expect(lightningWalletKitService.getLightningAddresses()).resolves.toEqual({name: 'lnd-2'});
		});

		it('is cleanly off once lightning is no longer configured', async () => {
			const lnd_client = fakeClient('lnd');
			(lndService.initializeWalletKitClient as jest.Mock).mockReturnValue(lnd_client);
			configService.get.mockReturnValue('lnd');
			await lightningWalletKitService.onModuleInit();
			configService.get.mockReturnValue(undefined);
			await serviceLifecycleService.restart(ServiceKind.lightning);
			expect(lnd_client.close).toHaveBeenCalledTimes(1);
			expect(lightningWalletKitService.isConfigured()).toBe(false);
		});
	});

	it('throws connection error when no client', async () => {
		configService.get.mockReturnValue('lnd');
		await lightningWalletKitService.onModuleInit();
		await expect(lightningWalletKitService.getLightningAddresses()).rejects.toBe(OrchardErrorCode.LightningRpcConnectionError);
	});

	it('delegates to LND and returns addresses', async () => {
		const client = {ListAddresses: jest.fn((req: any, cb: any) => cb(null, {account_with_addresses: []}))};
		(lndService.initializeWalletKitClient as jest.Mock).mockReturnValue(client);
		configService.get.mockReturnValue('lnd');
		await lightningWalletKitService.onModuleInit();
		await expect(lightningWalletKitService.getLightningAddresses()).resolves.toEqual({account_with_addresses: []});
	});

	it('isConfigured reflects whether a wallet kit client was built', async () => {
		configService.get.mockReturnValue('lnd');
		await lightningWalletKitService.onModuleInit();
		expect(lightningWalletKitService.isConfigured()).toBe(false);
		(lndService.initializeWalletKitClient as jest.Mock).mockReturnValue({});
		await lightningWalletKitService.onModuleInit();
		expect(lightningWalletKitService.isConfigured()).toBe(true);
	});

	it('delegates to CLN and maps addresses', async () => {
		const client = {
			ListAddresses: jest.fn((req: any, cb: any) => cb(null, {addresses: []})),
			ListFunds: jest.fn((req: any, cb: any) => cb(null, {outputs: []})),
		};
		(clnService.initializeWalletKitClient as jest.Mock).mockReturnValue(client);
		(clnService.mapClnAddresses as jest.Mock).mockReturnValue({account_with_addresses: []});
		configService.get.mockReturnValue('cln');
		await lightningWalletKitService.onModuleInit();
		await expect(lightningWalletKitService.getLightningAddresses()).resolves.toEqual({account_with_addresses: []});
	});

	it('maps UNAVAILABLE error to connection code', async () => {
		const client = {ListAddresses: jest.fn((req: any, cb: any) => cb(new Error('14 UNAVAILABLE'), null))};
		(lndService.initializeWalletKitClient as jest.Mock).mockReturnValue(client);
		configService.get.mockReturnValue('lnd');
		await lightningWalletKitService.onModuleInit();
		await expect(lightningWalletKitService.getLightningAddresses()).rejects.toBe(OrchardErrorCode.LightningRpcConnectionError);
	});

	it('unsupported method rejects with support error', async () => {
		const client = {} as any;
		(lndService.initializeWalletKitClient as jest.Mock).mockReturnValue(client);
		configService.get.mockReturnValue('lnd');
		await lightningWalletKitService.onModuleInit();
		await expect(lightningWalletKitService.getLightningAddresses()).rejects.toBe(OrchardErrorCode.LightningSupportError);
	});
});

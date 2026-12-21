/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {ConfigService} from '@nestjs/config';
import {Logger} from '@nestjs/common';
/* Application Dependencies */
import {mockGrpcModules} from '#server/test/grpc-esm-mocks';
import {CredentialService} from '#server/modules/credential/credential.service';
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
/* Local Dependencies */
import type {LndService as LndServiceType} from './lnd.service.js';

const {proto_loader, grpc} = await mockGrpcModules();
const {LndService} = await import('./lnd.service.js');

describe('LndService', () => {
	let lndService: LndServiceType;
	let configService: jest.Mocked<ConfigService>;
	let credentialService: jest.Mocked<CredentialService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				LndService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: CredentialService, useValue: {loadMacaroonHex: jest.fn(), loadPemOrPath: jest.fn()}},
			],
		}).compile();

		lndService = module.get(LndService);
		configService = module.get(ConfigService);
		credentialService = module.get(CredentialService);
	});

	it('should be defined', () => {
		expect(lndService).toBeDefined();
	});

	it('returns undefined client when credentials missing', () => {
		const client = lndService.initializeLightningClient();
		expect(client).toBeUndefined();
	});

	it('initializes client when credentials present', () => {
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'lightning':
					return {host: 'localhost', port: 10009, macaroon: 'hex:00', cert: 'CERT'};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		credentialService.loadMacaroonHex.mockReturnValue('00');
		credentialService.loadPemOrPath.mockReturnValue(Buffer.from('cert'));
		const createFromMetadataGenerator = jest.spyOn(grpc.credentials, 'createFromMetadataGenerator').mockReturnValue({} as any);
		const createSsl = jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
		const combine = jest.spyOn(grpc.credentials, 'combineChannelCredentials').mockReturnValue({} as any);
		proto_loader.loadSync.mockReturnValue({});
		grpc.loadPackageDefinition.mockReturnValue({lnrpc: {Lightning: jest.fn()}, walletrpc: {WalletKit: jest.fn()}});
		lndService.initializeLightningClient();
		lndService.initializeWalletKitClient();
		expect(createFromMetadataGenerator).toHaveBeenCalled();
		expect(createSsl).toHaveBeenCalled();
		expect(combine).toHaveBeenCalled();
		expect(proto_loader.loadSync).toHaveBeenCalledWith(['/orchard/proto/lnd/lightning.proto'], expect.any(Object));
		expect(grpc.loadPackageDefinition).toHaveBeenCalled();
	});

	it('logs a credential that cannot be loaded once, as an error, and builds nothing', () => {
		configService.get.mockImplementation((key: string) =>
			key === 'lightning' ? {host: 'lnd', port: '1', macaroon: '/m', cert: '/c'} : '/orchard',
		);
		credentialService.loadMacaroonHex.mockImplementation(() => {
			throw new CredentialError('LND macaroon', 'Cannot read LND macaroon');
		});
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		expect(lndService.initializeLightningClient()).toBeUndefined();
		expect(error_spy.mock.calls).toEqual([['Cannot read LND macaroon']]);
		error_spy.mockRestore();
	});

	it('logs an empty macaroon as an error and builds nothing', () => {
		configService.get.mockImplementation((key: string) =>
			key === 'lightning' ? {host: 'lnd', port: '1', macaroon: '====', cert: '/c'} : '/orchard',
		);
		const credential_service = new CredentialService();
		credentialService.loadMacaroonHex.mockImplementation((value, name) => credential_service.loadMacaroonHex(value, name));
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		expect(lndService.initializeLightningClient()).toBeUndefined();
		expect(error_spy.mock.calls).toEqual([['LND macaroon is empty — check the file or value']]);
		expect(credentialService.loadPemOrPath).not.toHaveBeenCalled();
		error_spy.mockRestore();
	});

	it('logs and rethrows a client that cannot be built', () => {
		configService.get.mockImplementation((key: string) =>
			key === 'lightning' ? {host: 'lnd', port: '1', macaroon: '/m', cert: '/c'} : '/orchard',
		);
		credentialService.loadMacaroonHex.mockReturnValue('00');
		credentialService.loadPemOrPath.mockReturnValue(Buffer.from('cert'));
		jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
		jest.spyOn(grpc.credentials, 'combineChannelCredentials').mockReturnValue({} as any);
		proto_loader.loadSync.mockImplementation(() => {
			throw new Error('boom');
		});
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		expect(() => lndService.initializeLightningClient()).toThrow('boom');
		expect(error_spy).toHaveBeenCalledWith('Failed to initialize Lightning gRPC client: boom');
		error_spy.mockRestore();
		proto_loader.loadSync.mockReset();
	});

	it('mapLndRequest constructs a LightningRequest', () => {
		const req = {description: 'x', expiry: 60};
		const out = lndService.mapLndRequest(req as any);
		expect(out.valid).toBe(true);
		expect(out.description).toBeDefined();
	});
});

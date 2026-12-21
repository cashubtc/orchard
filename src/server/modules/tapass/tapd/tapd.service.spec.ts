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
import type {TapdService as TapdServiceType} from './tapd.service.js';

const {proto_loader, grpc} = await mockGrpcModules();
const {TapdService} = await import('./tapd.service.js');

describe('TapdService', () => {
	let tapdService: TapdServiceType;
	let configService: jest.Mocked<ConfigService>;
	let credentialService: jest.Mocked<CredentialService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				TapdService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: CredentialService, useValue: {loadMacaroonHex: jest.fn(), loadPemOrPath: jest.fn()}},
			],
		}).compile();

		tapdService = module.get(TapdService);
		configService = module.get(ConfigService);
		credentialService = module.get(CredentialService);
	});

	it('should be defined', () => {
		expect(tapdService).toBeDefined();
	});

	it('returns undefined client when credentials missing', () => {
		configService.get.mockReturnValueOnce(undefined);
		configService.get.mockReturnValueOnce(undefined);
		configService.get.mockReturnValueOnce(undefined);
		configService.get.mockReturnValueOnce(undefined);
		const client = tapdService.initializeTaprootAssetsClient();
		expect(client).toBeUndefined();
	});

	it('initializes client when credentials present', () => {
		// Provide config
		configService.get.mockImplementation((key: string) => {
			switch (key) {
				case 'taproot_assets':
					return {host: 'localhost', port: 10029, macaroon: 'hex:00', cert: '-----BEGIN CERT-----\nX\n-----END CERT-----'};
				case 'server.assets_dir':
					return '/orchard';
				default:
					return undefined as any;
			}
		});
		credentialService.loadMacaroonHex.mockReturnValue('00');
		credentialService.loadPemOrPath.mockReturnValue(Buffer.from('cert'));

		// Spy on grpc to avoid real calls
		const metadata_add = jest.spyOn((grpc.Metadata as any).prototype, 'add').mockImplementation(() => undefined);
		const createFromMetadataGenerator = jest.spyOn(grpc.credentials, 'createFromMetadataGenerator').mockReturnValue({} as any);
		const createSsl = jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
		const combine = jest.spyOn(grpc.credentials, 'combineChannelCredentials').mockReturnValue({} as any);

		// Mock loadPackageDefinition -> namespace and client constructor
		proto_loader.loadSync.mockReturnValue({});
		const client_ctor = jest.fn();
		grpc.loadPackageDefinition.mockReturnValue({taprpc: {TaprootAssets: client_ctor}});

		tapdService.initializeTaprootAssetsClient();

		expect(createFromMetadataGenerator).toHaveBeenCalled();
		expect(createSsl).toHaveBeenCalled();
		expect(combine).toHaveBeenCalled();
		expect(proto_loader.loadSync).toHaveBeenCalledWith(['/orchard/proto/tapd/taprootassets.proto'], expect.any(Object));
		expect(grpc.loadPackageDefinition).toHaveBeenCalled();
		expect(client_ctor).toHaveBeenCalled();
		metadata_add.mockRestore();
	});

	it('logs a credential that cannot be loaded once, as an error, and builds nothing', () => {
		configService.get.mockImplementation((key: string) =>
			key === 'taproot_assets' ? {host: 'tapd', port: '1', macaroon: '/m', cert: '/c'} : '/orchard',
		);
		credentialService.loadMacaroonHex.mockReturnValue('00');
		credentialService.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('TAPD TLS certificate', 'Cannot read TAPD TLS certificate');
		});
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		expect(tapdService.initializeTaprootAssetsClient()).toBeUndefined();
		expect(error_spy.mock.calls).toEqual([['Cannot read TAPD TLS certificate']]);
		error_spy.mockRestore();
	});

	it('logs an empty macaroon as an error and builds nothing', () => {
		configService.get.mockImplementation((key: string) =>
			key === 'taproot_assets' ? {host: 'tapd', port: '1', macaroon: 'b64:', cert: '/c'} : '/orchard',
		);
		const credential_service = new CredentialService();
		credentialService.loadMacaroonHex.mockImplementation((value, name) => credential_service.loadMacaroonHex(value, name));
		const error_spy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		expect(tapdService.initializeTaprootAssetsClient()).toBeUndefined();
		expect(error_spy.mock.calls).toEqual([['TAPD macaroon is empty — check the file or value']]);
		expect(credentialService.loadPemOrPath).not.toHaveBeenCalled();
		error_spy.mockRestore();
	});
});

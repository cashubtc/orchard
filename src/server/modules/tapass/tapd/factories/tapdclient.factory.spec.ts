/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';

jest.unstable_mockModule('#server/modules/grpc/factories/grpcchannel.factory', () => ({
	createGrpcMacaroonChannel: jest.fn(() => 'CHANNEL'),
}));
jest.unstable_mockModule('#server/modules/grpc/factories/grpcclient.factory', () => ({createGrpcClient: jest.fn(() => 'CLIENT')}));

const {createGrpcMacaroonChannel} = (await import('#server/modules/grpc/factories/grpcchannel.factory')) as any;
const {createGrpcClient} = (await import('#server/modules/grpc/factories/grpcclient.factory')) as any;
const {createTapdChannel, createTapdTaprootAssetsClient} = await import('./tapdclient.factory.js');

describe('tapd client factory', () => {
	const config = {type: 'tapd', host: 'tapd', port: '10029', macaroon: '/m', cert: '/c'};
	const cert = Buffer.from('cert');
	let credential_service: any;

	beforeEach(() => {
		jest.clearAllMocks();
		credential_service = {loadMacaroonHex: jest.fn(() => 'abcd'), loadPemOrPath: jest.fn(() => cert)};
	});

	it('builds a macaroon channel from the loaded macaroon and certificate', () => {
		expect(createTapdChannel(config, credential_service)).toBe('CHANNEL');
		expect(credential_service.loadMacaroonHex).toHaveBeenCalledWith('/m', 'TAPD macaroon');
		expect(credential_service.loadPemOrPath).toHaveBeenCalledWith('/c', 'TAPD TLS certificate');
		expect(createGrpcMacaroonChannel).toHaveBeenCalledWith('tapd:10029', {cert, macaroon_hex: 'abcd'}, undefined);
	});

	it('checks the certificate as localhost when reached through Docker', () => {
		createTapdChannel({...config, host: 'host.docker.internal'}, credential_service);
		expect(createGrpcMacaroonChannel).toHaveBeenCalledWith('host.docker.internal:10029', expect.anything(), 'localhost');
	});

	it.each(['host', 'port', 'macaroon', 'cert'])('refuses a config without %s before loading anything', (field) => {
		expect(() => createTapdChannel({...config, [field]: ''}, credential_service)).toThrow(
			'Missing TAPD RPC credentials, secure connection cannot be established',
		);
		expect(credential_service.loadMacaroonHex).not.toHaveBeenCalled();
	});

	it('passes on a credential that cannot be loaded', () => {
		credential_service.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('TAPD TLS certificate', 'Cannot read TAPD TLS certificate');
		});
		expect(() => createTapdChannel(config, credential_service)).toThrow(CredentialError);
		expect(createGrpcMacaroonChannel).not.toHaveBeenCalled();
	});

	it('builds the TaprootAssets client from its proto', () => {
		expect(createTapdTaprootAssetsClient('CHANNEL' as any, '/orchard')).toBe('CLIENT');
		expect(createGrpcClient).toHaveBeenCalledWith(
			{proto_files: ['proto/tapd/taprootassets.proto'], package_namespace: 'taprpc', client_class: 'TaprootAssets'},
			'CHANNEL',
			'/orchard',
		);
	});
});

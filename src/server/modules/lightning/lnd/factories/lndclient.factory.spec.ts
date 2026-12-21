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
const {createLndChannel, createLndLightningClient, createLndWalletKitClient} = await import('./lndclient.factory.js');

describe('lnd client factory', () => {
	const config = {type: 'lnd', host: 'lnd', port: '10009', macaroon: '/m', cert: '/c', key: undefined, ca: undefined};
	const cert = Buffer.from('cert');
	let credential_service: any;

	beforeEach(() => {
		jest.clearAllMocks();
		credential_service = {loadMacaroonHex: jest.fn(() => 'abcd'), loadPemOrPath: jest.fn(() => cert)};
	});

	it('builds a macaroon channel from the loaded macaroon and certificate', () => {
		expect(createLndChannel(config, credential_service)).toBe('CHANNEL');
		expect(credential_service.loadMacaroonHex).toHaveBeenCalledWith('/m', 'LND macaroon');
		expect(credential_service.loadPemOrPath).toHaveBeenCalledWith('/c', 'LND TLS certificate');
		expect(createGrpcMacaroonChannel).toHaveBeenCalledWith('lnd:10009', {cert, macaroon_hex: 'abcd'}, undefined);
	});

	it('checks the certificate as localhost when reached through Docker', () => {
		createLndChannel({...config, host: 'host.docker.internal'}, credential_service);
		expect(createGrpcMacaroonChannel).toHaveBeenCalledWith('host.docker.internal:10009', expect.anything(), 'localhost');
	});

	it.each(['host', 'port', 'macaroon', 'cert'])('refuses a config without %s before loading anything', (field) => {
		expect(() => createLndChannel({...config, [field]: ''}, credential_service)).toThrow(
			'Missing LND RPC credentials, secure connection cannot be established',
		);
		expect(credential_service.loadMacaroonHex).not.toHaveBeenCalled();
	});

	it('passes on a credential that cannot be loaded', () => {
		credential_service.loadMacaroonHex.mockImplementation(() => {
			throw new CredentialError('LND macaroon', 'Cannot read LND macaroon');
		});
		expect(() => createLndChannel(config, credential_service)).toThrow(CredentialError);
		expect(createGrpcMacaroonChannel).not.toHaveBeenCalled();
	});

	it('builds the Lightning and WalletKit clients from their protos', () => {
		expect(createLndLightningClient('CHANNEL' as any, '/orchard')).toBe('CLIENT');
		expect(createGrpcClient).toHaveBeenLastCalledWith(
			{proto_files: ['proto/lnd/lightning.proto'], package_namespace: 'lnrpc', client_class: 'Lightning'},
			'CHANNEL',
			'/orchard',
		);
		createLndWalletKitClient('CHANNEL' as any, '/orchard');
		expect(createGrpcClient).toHaveBeenLastCalledWith(
			{
				proto_files: ['proto/lnd/lightning.proto', 'proto/lnd/walletkit.proto'],
				package_namespace: 'walletrpc',
				client_class: 'WalletKit',
			},
			'CHANNEL',
			'/orchard',
		);
	});
});

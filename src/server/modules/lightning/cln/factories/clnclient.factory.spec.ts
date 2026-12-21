/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';

jest.unstable_mockModule('#server/modules/grpc/factories/grpcchannel.factory', () => ({createGrpcMtlsChannel: jest.fn(() => 'CHANNEL')}));
jest.unstable_mockModule('#server/modules/grpc/factories/grpcclient.factory', () => ({createGrpcClient: jest.fn(() => 'CLIENT')}));

const {createGrpcMtlsChannel} = (await import('#server/modules/grpc/factories/grpcchannel.factory')) as any;
const {createGrpcClient} = (await import('#server/modules/grpc/factories/grpcclient.factory')) as any;
const {createClnChannel, createClnNodeClient} = await import('./clnclient.factory.js');

describe('cln client factory', () => {
	const config = {type: 'cln', host: 'cln', port: '9736', macaroon: undefined, cert: '/cert', key: '/key', ca: '/ca'};
	let credential_service: any;

	beforeEach(() => {
		jest.clearAllMocks();
		credential_service = {loadPemOrPath: jest.fn((value: string) => Buffer.from(value))};
	});

	it('loads the CA, certificate and key in that order and checks the certificate as localhost', () => {
		expect(createClnChannel(config, credential_service)).toBe('CHANNEL');
		expect(credential_service.loadPemOrPath.mock.calls).toEqual([
			['/ca', 'CLN CA certificate'],
			['/cert', 'CLN client certificate'],
			['/key', 'CLN client key'],
		]);
		expect(createGrpcMtlsChannel).toHaveBeenCalledWith(
			'cln:9736',
			{ca: Buffer.from('/ca'), cert: Buffer.from('/cert'), key: Buffer.from('/key')},
			'localhost',
		);
	});

	it('checks the certificate as cln when reached through Docker', () => {
		createClnChannel({...config, host: 'host.docker.internal'}, credential_service);
		expect(createGrpcMtlsChannel).toHaveBeenCalledWith('host.docker.internal:9736', expect.anything(), 'cln');
	});

	it.each(['host', 'port', 'cert', 'key', 'ca'])('refuses a config without %s before loading anything', (field) => {
		expect(() => createClnChannel({...config, [field]: ''}, credential_service)).toThrow(
			'Missing CLN gRPC mTLS credentials, secure connection cannot be established',
		);
		expect(credential_service.loadPemOrPath).not.toHaveBeenCalled();
	});

	it('passes on a credential that cannot be loaded', () => {
		credential_service.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('CLN CA certificate', 'Cannot read CLN CA certificate');
		});
		expect(() => createClnChannel(config, credential_service)).toThrow(CredentialError);
		expect(createGrpcMtlsChannel).not.toHaveBeenCalled();
	});

	it('builds the Node client from its protos', () => {
		expect(createClnNodeClient('CHANNEL' as any, '/orchard')).toBe('CLIENT');
		expect(createGrpcClient).toHaveBeenCalledWith(
			{proto_files: ['proto/cln/node.proto', 'proto/cln/primitives.proto'], package_namespace: 'cln', client_class: 'Node'},
			'CHANNEL',
			'/orchard',
		);
	});
});

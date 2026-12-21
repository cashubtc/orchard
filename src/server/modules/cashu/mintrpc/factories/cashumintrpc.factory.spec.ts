/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';

jest.unstable_mockModule('#server/modules/grpc/factories/grpcchannel.factory', () => ({
	createGrpcMtlsChannel: jest.fn(() => 'MTLS_CHANNEL'),
	createGrpcInsecureChannel: jest.fn(() => 'INSECURE_CHANNEL'),
}));

const {createGrpcMtlsChannel, createGrpcInsecureChannel} = (await import('#server/modules/grpc/factories/grpcchannel.factory')) as any;
const {createCashuMintRpcChannel} = await import('./cashumintrpc.factory.js');

describe('createCashuMintRpcChannel', () => {
	const config = {rpc_host: 'mint', rpc_port: '8086', rpc_mtls: true, rpc_key: '/key', rpc_cert: '/cert', rpc_ca: '/ca'} as any;
	let credential_service: any;

	beforeEach(() => {
		jest.clearAllMocks();
		credential_service = {loadPemOrPath: jest.fn((value: string) => Buffer.from(value))};
	});

	it('loads the key, certificate and CA in that order for mTLS, named by the label', () => {
		expect(createCashuMintRpcChannel(config, credential_service, 'CDK')).toBe('MTLS_CHANNEL');
		expect(credential_service.loadPemOrPath.mock.calls).toEqual([
			['/key', 'CDK client key'],
			['/cert', 'CDK client certificate'],
			['/ca', 'CDK CA certificate'],
		]);
		expect(createGrpcMtlsChannel).toHaveBeenCalledWith(
			'mint:8086',
			{ca: Buffer.from('/ca'), cert: Buffer.from('/cert'), key: Buffer.from('/key')},
			undefined,
		);
	});

	it('checks the certificate as localhost when reached through Docker', () => {
		createCashuMintRpcChannel({...config, rpc_host: 'host.docker.internal'}, credential_service, 'Nutshell');
		expect(createGrpcMtlsChannel).toHaveBeenCalledWith('host.docker.internal:8086', expect.anything(), 'localhost');
	});

	it('is insecure without mTLS, even through Docker, and loads nothing', () => {
		const channel = createCashuMintRpcChannel(
			{...config, rpc_host: 'host.docker.internal', rpc_mtls: false},
			credential_service,
			'CDK',
		);
		expect(channel).toBe('INSECURE_CHANNEL');
		expect(createGrpcInsecureChannel).toHaveBeenCalledWith('host.docker.internal:8086');
		expect(credential_service.loadPemOrPath).not.toHaveBeenCalled();
	});

	it.each(['rpc_host', 'rpc_port'])('refuses a config without %s', (field) => {
		expect(() => createCashuMintRpcChannel({...config, [field]: ''}, credential_service, 'CDK')).toThrow(
			'Missing RPC host or port, connection cannot be established',
		);
	});

	it('names every mTLS credential that is not set before loading any', () => {
		const run = () => createCashuMintRpcChannel({...config, rpc_ca: '', rpc_key: undefined}, credential_service, 'CDK');
		expect(run).toThrow(CredentialError);
		expect(run).toThrow('CDK mTLS credential(s) not set: CA certificate, client key');
		expect(() => createCashuMintRpcChannel({...config, rpc_cert: ''}, credential_service, 'Nutshell')).toThrow(
			'Nutshell mTLS credential(s) not set: client certificate',
		);
		expect(credential_service.loadPemOrPath).not.toHaveBeenCalled();
	});

	it('passes on a credential that cannot be loaded', () => {
		credential_service.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('CDK client key', 'Cannot read CDK client key');
		});
		expect(() => createCashuMintRpcChannel(config, credential_service, 'CDK')).toThrow('Cannot read CDK client key');
		expect(createGrpcMtlsChannel).not.toHaveBeenCalled();
	});
});

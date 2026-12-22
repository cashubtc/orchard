/* Core Dependencies */
import {expect} from '@jest/globals';

jest.unstable_mockModule('#server/modules/grpc/factories/grpcclient.factory', () => ({createGrpcClient: jest.fn(() => 'CLIENT')}));

const {createGrpcClient} = (await import('#server/modules/grpc/factories/grpcclient.factory')) as any;
const {createCdkMintClient, createCdkRpcMetadata, createCdkWalletClient} = await import('./cdkclient.factory.js');

describe('cdk client factory', () => {
	it('sends the protocol version cdk checks', () => {
		expect(createCdkRpcMetadata().get('x-cdk-protocol-version')).toEqual(['1.0.0']);
	});

	it('builds the mint and wallet clients from their protos', () => {
		expect(createCdkMintClient('CHANNEL' as any, '/orchard')).toBe('CLIENT');
		expect(createGrpcClient).toHaveBeenLastCalledWith(
			{proto_files: ['proto/cdk/cdk-mint-rpc.proto'], package_namespace: 'cdk_mint_management_v1', client_class: 'CdkMint'},
			'CHANNEL',
			'/orchard',
		);
		createCdkWalletClient('CHANNEL' as any, '/orchard');
		expect(createGrpcClient).toHaveBeenLastCalledWith(
			{proto_files: ['proto/cdk/wallet.proto'], package_namespace: 'cdk_mint_wallet_v1', client_class: 'WalletService'},
			'CHANNEL',
			'/orchard',
		);
	});
});

/* Core Dependencies */
import {expect} from '@jest/globals';

jest.unstable_mockModule('#server/modules/grpc/factories/grpcclient.factory', () => ({createGrpcClient: jest.fn(() => 'CLIENT')}));

const {createGrpcClient} = (await import('#server/modules/grpc/factories/grpcclient.factory')) as any;
const {createNutshellMintClient} = await import('./nutshellclient.factory.js');

describe('nutshell client factory', () => {
	it('builds the Mint client from its proto', () => {
		expect(createNutshellMintClient('CHANNEL' as any, '/orchard')).toBe('CLIENT');
		expect(createGrpcClient).toHaveBeenCalledWith(
			{proto_files: ['proto/nutshell/management.proto'], package_namespace: 'cashu', client_class: 'Mint'},
			'CHANNEL',
			'/orchard',
		);
	});
});

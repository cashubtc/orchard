/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {mockGrpcModules} from '#server/test/grpc-esm-mocks';

const {proto_loader, grpc} = await mockGrpcModules();
const {GRPC_PROTO_LOADER_OPTIONS} = await import('#server/modules/grpc/constants/grpc.constants');
const {createGrpcClient} = await import('./grpcclient.factory.js');

describe('createGrpcClient', () => {
	const channel = {address: 'node:10009', credentials: {} as any, options: {'grpc.default_authority': 'localhost'}};
	const definition = {proto_files: ['proto/a.proto', 'proto/b.proto'], package_namespace: 'pkg', client_class: 'Service'};

	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('loads the protos from the assets directory and constructs the client on the channel', () => {
		const Service = jest.fn();
		proto_loader.loadSync.mockReturnValue('DEF');
		grpc.loadPackageDefinition.mockReturnValue({pkg: {Service}});
		const client = createGrpcClient(definition, channel, '/orchard');
		expect(proto_loader.loadSync).toHaveBeenCalledWith(['/orchard/proto/a.proto', '/orchard/proto/b.proto'], GRPC_PROTO_LOADER_OPTIONS);
		expect(grpc.loadPackageDefinition).toHaveBeenCalledWith('DEF');
		expect(Service).toHaveBeenCalledWith('node:10009', channel.credentials, channel.options);
		expect(client).toBe(Service.mock.instances[0]);
	});

	it('throws when a proto cannot be loaded', () => {
		proto_loader.loadSync.mockImplementation(() => {
			throw new Error('ENOENT: proto/a.proto');
		});
		expect(() => createGrpcClient(definition, channel, '/orchard')).toThrow('ENOENT: proto/a.proto');
	});
});

/* Core Dependencies */
import * as path from 'path';
/* Vendor Dependencies */
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
/* Native Dependencies */
import {GRPC_PROTO_LOADER_OPTIONS} from '#server/modules/grpc/constants/grpc.constants';
import type {GrpcChannel, GrpcClientDefinition} from '#server/modules/grpc/types/grpc.types';

/** Loads a service's proto files from the assets directory and constructs its client on the given channel */
export function createGrpcClient(definition: GrpcClientDefinition, channel: GrpcChannel, assets_dir: string): grpc.Client {
	const proto_paths = definition.proto_files.map((proto_file) => path.join(assets_dir, proto_file));
	const package_definition = protoLoader.loadSync(proto_paths, GRPC_PROTO_LOADER_OPTIONS);
	const grpc_package = grpc.loadPackageDefinition(package_definition)[definition.package_namespace] as grpc.GrpcObject;
	const ClientConstructor = grpc_package[definition.client_class] as grpc.ServiceClientConstructor;
	return new ClientConstructor(channel.address, channel.credentials, channel.options);
}

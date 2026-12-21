/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';
/* Application Dependencies */
import {createGrpcClient} from '#server/modules/grpc/factories/grpcclient.factory';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** nutshell's mint management service client */
export function createNutshellMintClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{proto_files: ['proto/nutshell/management.proto'], package_namespace: 'cashu', client_class: 'Mint'},
		channel,
		assets_dir,
	);
}

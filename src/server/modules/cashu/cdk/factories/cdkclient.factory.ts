/* Vendor Dependencies */
import {type Client, Metadata} from '@grpc/grpc-js';
/* Application Dependencies */
import {createGrpcClient} from '#server/modules/grpc/factories/grpcclient.factory';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** Headers cdk requires on every mint RPC call */
export function createCdkRpcMetadata(): Metadata {
	const metadata = new Metadata();
	metadata.set('x-cdk-protocol-version', '1.0.0');
	return metadata;
}

/** cdk's mint management service client */
export function createCdkMintClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{proto_files: ['proto/cdk/cdk-mint-rpc.proto'], package_namespace: 'cdk_mint_management_v1', client_class: 'CdkMint'},
		channel,
		assets_dir,
	);
}

/** cdk's on-chain wallet service client, served on the mint RPC port since cdk 0.18 */
export function createCdkWalletClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{proto_files: ['proto/cdk/wallet.proto'], package_namespace: 'cdk_mint_wallet_v1', client_class: 'WalletService'},
		channel,
		assets_dir,
	);
}

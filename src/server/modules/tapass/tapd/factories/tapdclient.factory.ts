/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';
/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import type {CredentialService} from '#server/modules/credential/credential.service';
import {createGrpcMacaroonChannel} from '#server/modules/grpc/factories/grpcchannel.factory';
import {createGrpcClient} from '#server/modules/grpc/factories/grpcclient.factory';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** Channel to tapd over TLS with a macaroon; reached through Docker's host alias, its certificate is checked as localhost */
export function createTapdChannel(config: Config['taproot_assets'], credential_service: CredentialService): GrpcChannel {
	const {host, port, macaroon, cert} = config;
	if (!host || !port || !macaroon || !cert) throw new Error('Missing TAPD RPC credentials, secure connection cannot be established');
	const macaroon_hex = credential_service.loadMacaroonHex(macaroon, 'TAPD macaroon');
	const cert_content = credential_service.loadPemOrPath(cert, 'TAPD TLS certificate');
	const authority = host.includes('host.docker.internal') ? 'localhost' : undefined;
	return createGrpcMacaroonChannel(`${host}:${port}`, {cert: cert_content, macaroon_hex}, authority);
}

/** tapd's TaprootAssets service client */
export function createTapdTaprootAssetsClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{proto_files: ['proto/tapd/taprootassets.proto'], package_namespace: 'taprpc', client_class: 'TaprootAssets'},
		channel,
		assets_dir,
	);
}

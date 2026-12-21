/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';
/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import type {CredentialService} from '#server/modules/credential/credential.service';
import {createGrpcMacaroonChannel} from '#server/modules/grpc/factories/grpcchannel.factory';
import {createGrpcClient} from '#server/modules/grpc/factories/grpcclient.factory';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** Channel to lnd over TLS with a macaroon; reached through Docker's host alias, its certificate is checked as localhost */
export function createLndChannel(config: Config['lightning'], credential_service: CredentialService): GrpcChannel {
	const {host, port, macaroon, cert} = config;
	if (!host || !port || !macaroon || !cert) throw new Error('Missing LND RPC credentials, secure connection cannot be established');
	const macaroon_hex = credential_service.loadMacaroonHex(macaroon, 'LND macaroon');
	const cert_content = credential_service.loadPemOrPath(cert, 'LND TLS certificate');
	const authority = host.includes('host.docker.internal') ? 'localhost' : undefined;
	return createGrpcMacaroonChannel(`${host}:${port}`, {cert: cert_content, macaroon_hex}, authority);
}

/** lnd's Lightning service client */
export function createLndLightningClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{proto_files: ['proto/lnd/lightning.proto'], package_namespace: 'lnrpc', client_class: 'Lightning'},
		channel,
		assets_dir,
	);
}

/** lnd's WalletKit service client */
export function createLndWalletKitClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{
			proto_files: ['proto/lnd/lightning.proto', 'proto/lnd/walletkit.proto'],
			package_namespace: 'walletrpc',
			client_class: 'WalletKit',
		},
		channel,
		assets_dir,
	);
}

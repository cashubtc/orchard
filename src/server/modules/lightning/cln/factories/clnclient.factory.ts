/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';
/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import type {CredentialService} from '#server/modules/credential/credential.service';
import {createGrpcMtlsChannel} from '#server/modules/grpc/factories/grpcchannel.factory';
import {createGrpcClient} from '#server/modules/grpc/factories/grpcclient.factory';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** Channel to cln over mutual TLS; its certificate is checked as cln through Docker's host alias, as localhost otherwise */
export function createClnChannel(config: Config['lightning'], credential_service: CredentialService): GrpcChannel {
	const {host, port, cert, key, ca} = config;
	if (!host || !port || !cert || !key || !ca) {
		throw new Error('Missing CLN gRPC mTLS credentials, secure connection cannot be established');
	}
	const ca_content = credential_service.loadPemOrPath(ca, 'CLN CA certificate');
	const cert_content = credential_service.loadPemOrPath(cert, 'CLN client certificate');
	const key_content = credential_service.loadPemOrPath(key, 'CLN client key');
	const authority = host.includes('host.docker.internal') ? 'cln' : 'localhost';
	return createGrpcMtlsChannel(`${host}:${port}`, {ca: ca_content, cert: cert_content, key: key_content}, authority);
}

/** cln's Node service client, which serves both lightning and wallet calls */
export function createClnNodeClient(channel: GrpcChannel, assets_dir: string): Client {
	return createGrpcClient(
		{proto_files: ['proto/cln/node.proto', 'proto/cln/primitives.proto'], package_namespace: 'cln', client_class: 'Node'},
		channel,
		assets_dir,
	);
}

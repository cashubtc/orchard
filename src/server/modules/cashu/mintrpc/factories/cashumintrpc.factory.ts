/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
import type {CredentialService} from '#server/modules/credential/credential.service';
import {createGrpcInsecureChannel, createGrpcMtlsChannel} from '#server/modules/grpc/factories/grpcchannel.factory';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** Channel to a mint's management RPC, insecure unless mTLS is on; `label` names the mint in errors; reached through Docker's host alias, its certificate is checked as localhost */
export function createCashuMintRpcChannel(config: Config['cashu'], credential_service: CredentialService, label: string): GrpcChannel {
	const {rpc_host, rpc_port, rpc_mtls, rpc_key, rpc_cert, rpc_ca} = config;
	if (!rpc_host || !rpc_port) throw new Error('Missing RPC host or port, connection cannot be established');
	const address = `${rpc_host}:${rpc_port}`;
	if (!rpc_mtls) return createGrpcInsecureChannel(address);
	const missing = [!rpc_ca && 'CA certificate', !rpc_cert && 'client certificate', !rpc_key && 'client key'].filter(Boolean).join(', ');
	if (missing) throw new CredentialError(missing, `${label} mTLS credential(s) not set: ${missing}`);
	const key_content = credential_service.loadPemOrPath(rpc_key, `${label} client key`);
	const cert_content = credential_service.loadPemOrPath(rpc_cert, `${label} client certificate`);
	const ca_content = credential_service.loadPemOrPath(rpc_ca, `${label} CA certificate`);
	const authority = rpc_host.includes('host.docker.internal') ? 'localhost' : undefined;
	return createGrpcMtlsChannel(address, {ca: ca_content, cert: cert_content, key: key_content}, authority);
}

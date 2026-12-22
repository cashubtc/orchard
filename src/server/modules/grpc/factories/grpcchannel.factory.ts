/* Core Dependencies */
import {isIP} from 'node:net';
import {checkServerIdentity} from 'node:tls';
/* Vendor Dependencies */
import * as grpc from '@grpc/grpc-js';
/* Native Dependencies */
import {GrpcThrowawayCredentials} from '#server/modules/grpc/classes/grpc-throwaway-credentials.class';
import {GRPC_IP_HOST_SERVER_NAME} from '#server/modules/grpc/constants/grpc.constants';
import type {GrpcChannel, GrpcMacaroonCredentials, GrpcMtlsCredentials} from '#server/modules/grpc/types/grpc.types';

/** Channel verified by the server's TLS certificate that sends a macaroon with every call */
export function createGrpcMacaroonChannel(address: string, credentials: GrpcMacaroonCredentials, authority?: string): GrpcChannel {
	const metadata = new grpc.Metadata();
	metadata.add('macaroon', credentials.macaroon_hex);
	const macaroon_creds = grpc.credentials.createFromMetadataGenerator((_args, callback) => {
		callback(null, metadata);
	});
	const ip = authority ? null : getIpHost(address);
	const ssl_creds = createTlsCredentials(ip, credentials.cert);
	return {
		address,
		credentials: grpc.credentials.combineChannelCredentials(ssl_creds, macaroon_creds),
		options: getServerNameOptions(ip, authority),
	};
}

/** Channel over mutual TLS */
export function createGrpcMtlsChannel(address: string, credentials: GrpcMtlsCredentials, authority?: string): GrpcChannel {
	const ip = authority ? null : getIpHost(address);
	const channel_credentials = createTlsCredentials(ip, credentials.ca, credentials.key, credentials.cert);
	return {address, credentials: channel_credentials, options: getServerNameOptions(ip, authority)};
}

/** Channel with no transport security */
export function createGrpcInsecureChannel(address: string): GrpcChannel {
	return {address, credentials: grpc.credentials.createInsecure(), options: undefined};
}

/** The same channel for a client that is closed right after use, leaving no connection behind */
export function createGrpcThrowawayChannel(channel: GrpcChannel): GrpcChannel {
	return {...channel, credentials: new GrpcThrowawayCredentials(channel.credentials)};
}

/** The IP address an address dials, without IPv6 brackets; null for a host name */
function getIpHost(address: string): string | null {
	const host = grpc.experimental.splitHostPort(address)?.host;
	return host && isIP(host) ? host : null;
}

/** TLS credentials; given an IP address, they check the server's certificate against it instead of the server name */
function createTlsCredentials(ip: string | null, ...pems: [ca: Buffer, key?: Buffer, cert?: Buffer]): grpc.ChannelCredentials {
	if (!ip) return grpc.credentials.createSsl(...pems);
	const [ca, key, cert] = pems;
	return grpc.credentials.createSsl(ca, key, cert, {checkServerIdentity: (_name, server_cert) => checkServerIdentity(ip, server_cert)});
}

/** Options that keep an IP address out of the TLS server name, which Node 26 refuses, or verify and address the server by authority */
function getServerNameOptions(ip: string | null, authority: string | undefined): grpc.ChannelOptions | undefined {
	if (ip) return {'grpc.ssl_target_name_override': GRPC_IP_HOST_SERVER_NAME};
	if (!authority) return undefined;
	return {'grpc.ssl_target_name_override': authority, 'grpc.default_authority': authority};
}

/* Vendor Dependencies */
import * as grpc from '@grpc/grpc-js';
/* Native Dependencies */
import {GrpcThrowawayCredentials} from '#server/modules/grpc/classes/grpc-throwaway-credentials.class';
import type {GrpcChannel, GrpcMacaroonCredentials, GrpcMtlsCredentials} from '#server/modules/grpc/types/grpc.types';

/** Channel verified by the server's TLS certificate that sends a macaroon with every call */
export function createGrpcMacaroonChannel(address: string, credentials: GrpcMacaroonCredentials, authority?: string): GrpcChannel {
	const metadata = new grpc.Metadata();
	metadata.add('macaroon', credentials.macaroon_hex);
	const macaroon_creds = grpc.credentials.createFromMetadataGenerator((_args, callback) => {
		callback(null, metadata);
	});
	const ssl_creds = grpc.credentials.createSsl(credentials.cert);
	return {
		address,
		credentials: grpc.credentials.combineChannelCredentials(ssl_creds, macaroon_creds),
		options: getAuthorityOptions(authority),
	};
}

/** Channel over mutual TLS */
export function createGrpcMtlsChannel(address: string, credentials: GrpcMtlsCredentials, authority?: string): GrpcChannel {
	const channel_credentials = grpc.credentials.createSsl(credentials.ca, credentials.key, credentials.cert);
	return {address, credentials: channel_credentials, options: getAuthorityOptions(authority)};
}

/** Channel with no transport security */
export function createGrpcInsecureChannel(address: string): GrpcChannel {
	return {address, credentials: grpc.credentials.createInsecure(), options: undefined};
}

/** The same channel for a client that is closed right after use, leaving no connection behind */
export function createGrpcThrowawayChannel(channel: GrpcChannel): GrpcChannel {
	return {...channel, credentials: new GrpcThrowawayCredentials(channel.credentials)};
}

/** Options that verify and address the server under another name than the host dialed */
function getAuthorityOptions(authority: string | undefined): grpc.ChannelOptions | undefined {
	if (!authority) return undefined;
	return {'grpc.ssl_target_name_override': authority, 'grpc.default_authority': authority};
}

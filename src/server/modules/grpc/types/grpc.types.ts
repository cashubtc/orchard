/* Vendor Dependencies */
import type {ChannelCredentials, ChannelOptions} from '@grpc/grpc-js';

/** Where a gRPC client connects and how it authenticates */
export type GrpcChannel = {
	address: string;
	credentials: ChannelCredentials;
	options: ChannelOptions | undefined;
};

/** Proto files, relative to the assets directory, and the service client they define */
export type GrpcClientDefinition = {
	proto_files: string[];
	package_namespace: string;
	client_class: string;
};

/** TLS certificate of the server and the hex macaroon sent with every call */
export type GrpcMacaroonCredentials = {
	cert: Buffer;
	macaroon_hex: string;
};

/** CA certificate and the client's own certificate and key for mutual TLS */
export type GrpcMtlsCredentials = {
	ca: Buffer;
	cert: Buffer;
	key: Buffer;
};

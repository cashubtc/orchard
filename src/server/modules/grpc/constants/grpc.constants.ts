/* Vendor Dependencies */
import type {Options} from '@grpc/proto-loader';

/** TLS server name sent for a host that is an IP address, which TLS does not allow there; the certificate is never checked by it */
export const GRPC_IP_HOST_SERVER_NAME = 'ip-address.invalid';

/** Proto loader options every Orchard gRPC client is built with */
export const GRPC_PROTO_LOADER_OPTIONS: Options = {
	keepCase: true,
	longs: String,
	enums: String,
	defaults: true,
	oneofs: true,
};

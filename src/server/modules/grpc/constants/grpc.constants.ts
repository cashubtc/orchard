/* Vendor Dependencies */
import type {Options} from '@grpc/proto-loader';

/** Proto loader options every Orchard gRPC client is built with */
export const GRPC_PROTO_LOADER_OPTIONS: Options = {
	keepCase: true,
	longs: String,
	enums: String,
	defaults: true,
	oneofs: true,
};

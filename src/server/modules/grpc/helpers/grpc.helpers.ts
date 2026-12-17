/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';

/** Release a client's transport; generated services may define their own close RPC, so the channel is closed directly */
export function closeGrpcChannel(client: Client | null | undefined): void {
	client?.getChannel().close();
}

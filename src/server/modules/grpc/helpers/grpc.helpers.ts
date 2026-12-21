/* Core Dependencies */
import type {Logger} from '@nestjs/common';
/* Vendor Dependencies */
import type {CallOptions, Client, Metadata, ServiceError} from '@grpc/grpc-js';
import {DateTime} from 'luxon';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
/* Native Dependencies */
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';

/** Release a client's transport; generated services may define their own close RPC, so the channel is closed directly */
export function closeGrpcChannel(client: Client | null | undefined): void {
	client?.getChannel().close();
}

/** One unary call that fails with DEADLINE_EXCEEDED once the time limit passes; rejects with the raw ServiceError */
export function callGrpcUnary<T>(client: Client, method: string, request: object, timeout_ms: number, metadata: Metadata): Promise<T> {
	const options: CallOptions = {deadline: DateTime.now().plus({milliseconds: timeout_ms}).toJSDate()};
	return new Promise((resolve, reject) =>
		client[method](request, metadata, options, (error: ServiceError | null, response: T) =>
			error ? reject(error) : resolve(response),
		),
	);
}

/** The built channel, or null with the reason logged: credential problems at error, anything else at warn */
export function tryCreateGrpcChannel<T extends GrpcChannel>(logger: Pick<Logger, 'error' | 'warn'>, create: () => T): T | null {
	try {
		return create();
	} catch (error) {
		if (error instanceof CredentialError) logger.error(error.message);
		else logger.warn(error.message);
		return null;
	}
}

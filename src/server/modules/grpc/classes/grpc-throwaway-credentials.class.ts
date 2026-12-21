/* Core Dependencies */
import type {Socket} from 'node:net';
/* Vendor Dependencies */
import {type CallCredentials, ChannelCredentials, type ChannelOptions, type experimental} from '@grpc/grpc-js';

/** Credentials for a short-lived channel: closing it also drops a connection still being set up, which grpc-js leaves open */
export class GrpcThrowawayCredentials extends ChannelCredentials {
	constructor(private readonly credentials: ChannelCredentials) {
		super();
	}

	public _isSecure(): boolean {
		return this.credentials._isSecure();
	}

	/** Equal to nothing else, so the channel never shares a running client's connection */
	public _equals(other: ChannelCredentials): boolean {
		return this === other;
	}

	public _createSecureConnector(
		target: experimental.GrpcUri,
		options: ChannelOptions,
		call_credentials?: CallCredentials,
	): experimental.SecureConnector {
		return new GrpcThrowawayConnector(this.credentials._createSecureConnector(target, options, call_credentials));
	}
}

/** Connector that destroys its socket when grpc-js releases it */
class GrpcThrowawayConnector implements experimental.SecureConnector {
	private socket: Socket | null = null;
	private destroyed = false;

	constructor(private readonly connector: experimental.SecureConnector) {}

	public async connect(socket: Socket): Promise<experimental.SecureConnectResult> {
		// grpc-js destroys the socket of a connector that throws
		if (this.destroyed) throw new Error('Channel closed');
		this.socket = socket;
		return this.connector.connect(socket);
	}

	public waitForReady(): Promise<void> {
		return this.connector.waitForReady();
	}

	public getCallCredentials(): CallCredentials {
		return this.connector.getCallCredentials();
	}

	/** An established connection gets to say goodbye first */
	public destroy(): void {
		this.destroyed = true;
		this.connector.destroy();
		setImmediate(() => this.socket?.destroy());
	}
}

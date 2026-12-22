/* Core Dependencies */
import {expect} from '@jest/globals';
import {once} from 'node:events';
import {type AddressInfo, createServer, type Server, type Socket} from 'node:net';
/* Vendor Dependencies */
import {type ChannelCredentials, Client, credentials} from '@grpc/grpc-js';
/* Local Dependencies */
import {GrpcThrowawayCredentials} from './grpc-throwaway-credentials.class.js';

describe('GrpcThrowawayCredentials', () => {
	let server: Server;
	let sockets: Socket[];

	/** Calls a peer that never answers, then closes the channel once the handshake has begun */
	async function callSilentPeer(channel_credentials: ChannelCredentials): Promise<Error> {
		// Node 26 refuses a TLS handshake whose server name is an IP address
		const options = {'grpc.ssl_target_name_override': 'localhost'};
		const client = new Client(`127.0.0.1:${(server.address() as AddressInfo).port}`, channel_credentials, options);
		const accepted = once(server, 'connection');
		const error = new Promise<Error>((resolve) =>
			client.makeUnaryRequest('/service/method', Buffer.from, Buffer.from, Buffer.alloc(0), {deadline: Infinity}, resolve),
		);
		const [socket] = await accepted;
		await once(socket, 'data');
		client.getChannel().close();
		return error;
	}

	beforeEach(async () => {
		sockets = [];
		server = createServer((socket) => {
			sockets.push(socket);
			socket.on('error', () => undefined);
		});
		server.listen(0, '127.0.0.1');
		await once(server, 'listening');
	});

	afterEach(() => {
		sockets.forEach((socket) => socket.destroy());
		server.close();
	});

	it.each([
		['plaintext', credentials.createInsecure()],
		['TLS', credentials.createSsl()],
	])('drops an unfinished %s connection when its channel closes', async (_label, channel_credentials) => {
		await callSilentPeer(new GrpcThrowawayCredentials(channel_credentials));
		if (!sockets[0].destroyed) await once(sockets[0], 'close');
		expect(sockets).toHaveLength(1);
		expect(sockets[0].destroyed).toBe(true);
	});

	it('refuses a socket that connects after its channel closed', async () => {
		const throwaway = new GrpcThrowawayCredentials(credentials.createInsecure());
		const connector = throwaway._createSecureConnector({path: 'node:1'}, {});
		connector.destroy();
		await expect(connector.connect({} as Socket)).rejects.toThrow('Channel closed');
	});

	it('is as secure as what it wraps and equal only to itself', () => {
		const insecure = credentials.createInsecure();
		const throwaway = new GrpcThrowawayCredentials(insecure);
		expect(throwaway._isSecure()).toBe(false);
		expect(new GrpcThrowawayCredentials(credentials.createSsl())._isSecure()).toBe(true);
		expect(throwaway._equals(throwaway)).toBe(true);
		expect(throwaway._equals(insecure)).toBe(false);
		expect(insecure._equals(throwaway)).toBe(false);
	});
});

/* Core Dependencies */
import {expect} from '@jest/globals';
import {networkInterfaces} from 'node:os';
/* Vendor Dependencies */
import * as grpc from '@grpc/grpc-js';
import {DateTime} from 'luxon';
/* Application Dependencies */
import {type TlsCertificate, createTlsCertificate} from '#server/test/tls-certificate';
/* Native Dependencies */
import {GrpcThrowawayCredentials} from '#server/modules/grpc/classes/grpc-throwaway-credentials.class';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';
/* Local Dependencies */
import {
	createGrpcInsecureChannel,
	createGrpcMacaroonChannel,
	createGrpcMtlsChannel,
	createGrpcThrowawayChannel,
} from './grpcchannel.factory.js';

describe('grpc channel factories', () => {
	const ca = Buffer.from('ca');
	const cert = Buffer.from('cert');
	const key = Buffer.from('key');
	const authority_options = {'grpc.ssl_target_name_override': 'localhost', 'grpc.default_authority': 'localhost'};

	afterEach(() => {
		jest.restoreAllMocks();
	});

	describe('createGrpcMacaroonChannel', () => {
		it('combines the TLS certificate with a macaroon sent as call metadata', () => {
			const ssl = {} as any;
			const macaroon = {} as any;
			const combined = {} as any;
			const create_ssl = jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue(ssl);
			const from_generator = jest.spyOn(grpc.credentials, 'createFromMetadataGenerator').mockReturnValue(macaroon);
			const combine = jest.spyOn(grpc.credentials, 'combineChannelCredentials').mockReturnValue(combined);
			const channel = createGrpcMacaroonChannel('lnd:10009', {cert, macaroon_hex: 'abcd'});
			expect(create_ssl).toHaveBeenCalledWith(cert);
			expect(combine).toHaveBeenCalledWith(ssl, macaroon);
			expect(channel).toEqual({address: 'lnd:10009', credentials: combined, options: undefined});
			const callback = jest.fn();
			(from_generator.mock.calls[0][0] as any)({}, callback);
			expect(callback.mock.calls[0][1].get('macaroon')).toEqual(['abcd']);
		});

		it('verifies and addresses the server under the given authority', () => {
			jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue({} as any);
			jest.spyOn(grpc.credentials, 'combineChannelCredentials').mockReturnValue({} as any);
			expect(createGrpcMacaroonChannel('host.docker.internal:10009', {cert, macaroon_hex: 'ab'}, 'localhost').options).toEqual(
				authority_options,
			);
		});
	});

	describe('createGrpcMtlsChannel', () => {
		it('builds mutual TLS from the CA, key and certificate in the order grpc takes them', () => {
			const ssl = {} as any;
			const create_ssl = jest.spyOn(grpc.credentials, 'createSsl').mockReturnValue(ssl);
			const channel = createGrpcMtlsChannel('cln:9736', {ca, cert, key}, 'localhost');
			expect(create_ssl).toHaveBeenCalledWith(ca, key, cert);
			expect(channel).toEqual({address: 'cln:9736', credentials: ssl, options: authority_options});
		});
	});

	describe('createGrpcInsecureChannel', () => {
		it('has no transport security and no options', () => {
			const insecure = {} as any;
			jest.spyOn(grpc.credentials, 'createInsecure').mockReturnValue(insecure);
			const create_ssl = jest.spyOn(grpc.credentials, 'createSsl');
			expect(createGrpcInsecureChannel('mint:8086')).toEqual({address: 'mint:8086', credentials: insecure, options: undefined});
			expect(create_ssl).not.toHaveBeenCalled();
		});
	});

	describe('createGrpcThrowawayChannel', () => {
		it('changes only the credentials', () => {
			const channel = {address: 'cln:9736', credentials: grpc.credentials.createInsecure(), options: authority_options};
			const throwaway = createGrpcThrowawayChannel(channel);
			expect(throwaway).toEqual({...channel, credentials: expect.any(GrpcThrowawayCredentials)});
		});
	});

	describe('over TLS', () => {
		const orchard = createTlsCertificate(['orchard'], []);
		const covers_ip = createTlsCertificate([], [Buffer.from([127, 0, 0, 1]), Buffer.from([...Array(15).fill(0), 1])]);
		const covers_localhost = createTlsCertificate(['localhost'], []);
		const has_ipv6 = Object.values(networkInterfaces()).some((addresses) => addresses?.some(({address}) => address === '::1'));
		const itWithIpv6 = has_ipv6 ? it : it.skip;
		let server: grpc.Server;
		let port: number;

		/** Starts a server on the host that answers every call with the authority it was sent */
		async function listen(host: string, certificate: TlsCertificate, client_ca: Buffer | null): Promise<void> {
			const method = {
				path: '/service/method',
				requestStream: false,
				responseStream: false,
				requestSerialize: Buffer.from,
				requestDeserialize: Buffer.from,
				responseSerialize: Buffer.from,
				responseDeserialize: Buffer.from,
			} as const;
			const answer: grpc.handleUnaryCall<Buffer, Buffer> = (request, callback) => callback(null, Buffer.from(request.getHost()));
			server.addService({method}, {method: answer});
			const key_pair = {private_key: certificate.key, cert_chain: certificate.cert};
			const server_credentials = grpc.ServerCredentials.createSsl(client_ca, [key_pair], client_ca !== null);
			port = await new Promise<number>((resolve, reject) =>
				server.bindAsync(`${host}:0`, server_credentials, (error, bound_port) => (error ? reject(error) : resolve(bound_port))),
			);
		}

		/** The authority the server was sent, or the reason the call failed */
		async function call({address, credentials, options}: GrpcChannel): Promise<string> {
			const client = new grpc.Client(address, credentials, options);
			const deadline = DateTime.now().plus({seconds: 4}).toJSDate();
			const answer = await new Promise<string>((resolve) =>
				client.makeUnaryRequest('/service/method', Buffer.from, String, Buffer.alloc(0), {deadline}, (error, authority) =>
					resolve(error ? error.details : authority!),
				),
			);
			client.close();
			return answer;
		}

		beforeEach(() => {
			server = new grpc.Server();
		});

		afterEach(() => {
			server.forceShutdown();
		});

		describe.each([
			{
				name: 'createGrpcMacaroonChannel',
				client_ca: null,
				create: (host: string, ca: Buffer, authority?: string) =>
					createGrpcMacaroonChannel(`${host}:${port}`, {cert: ca, macaroon_hex: 'ab'}, authority),
			},
			{
				name: 'createGrpcMtlsChannel',
				client_ca: orchard.cert,
				create: (host: string, ca: Buffer, authority?: string) =>
					createGrpcMtlsChannel(`${host}:${port}`, {ca, ...orchard}, authority),
			},
		])('$name', ({client_ca, create}) => {
			it('connects to an IPv4 address its certificate covers', async () => {
				await listen('127.0.0.1', covers_ip, client_ca);
				expect(await call(create('127.0.0.1', covers_ip.cert))).toBe(`127.0.0.1:${port}`);
			});

			it('rejects an IPv4 address its certificate does not cover', async () => {
				await listen('127.0.0.1', covers_localhost, client_ca);
				expect(await call(create('127.0.0.1', covers_localhost.cert))).toContain("IP: 127.0.0.1 is not in the cert's list");
			});

			itWithIpv6('connects to an IPv6 address its certificate covers', async () => {
				await listen('[::1]', covers_ip, client_ca);
				expect(await call(create('[::1]', covers_ip.cert))).toBe(`[::1]:${port}`);
			});

			itWithIpv6('rejects an IPv6 address its certificate does not cover', async () => {
				await listen('[::1]', covers_localhost, client_ca);
				expect(await call(create('[::1]', covers_localhost.cert))).toContain("IP: ::1 is not in the cert's list");
			});

			it('rejects an IP address when it does not trust the certificate', async () => {
				await listen('127.0.0.1', covers_ip, client_ca);
				expect(await call(create('127.0.0.1', covers_localhost.cert))).toContain('self-signed certificate');
			});

			it('checks a host name by that name', async () => {
				await listen('127.0.0.1', covers_localhost, client_ca);
				expect(await call(create('localhost', covers_localhost.cert))).toBe(`localhost:${port}`);
			});

			it('rejects a host name its certificate does not cover', async () => {
				await listen('127.0.0.1', covers_ip, client_ca);
				expect(await call(create('localhost', covers_ip.cert))).toContain('ERR_TLS_CERT_ALTNAME_INVALID');
			});

			it('checks an IP address by the given authority instead', async () => {
				await listen('127.0.0.1', covers_localhost, client_ca);
				expect(await call(create('127.0.0.1', covers_localhost.cert, 'localhost'))).toBe('localhost');
			});

			it('rejects a given authority its certificate does not cover, even if it covers the IP address', async () => {
				await listen('127.0.0.1', covers_ip, client_ca);
				expect(await call(create('127.0.0.1', covers_ip.cert, 'localhost'))).toContain('ERR_TLS_CERT_ALTNAME_INVALID');
			});
		});
	});
});

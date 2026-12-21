/* Core Dependencies */
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import * as grpc from '@grpc/grpc-js';
/* Native Dependencies */
import {GrpcThrowawayCredentials} from '#server/modules/grpc/classes/grpc-throwaway-credentials.class';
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
});

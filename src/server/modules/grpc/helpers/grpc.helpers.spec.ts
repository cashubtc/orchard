/* Core Dependencies */
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
/* Local Dependencies */
import {closeGrpcChannel, tryCreateGrpcChannel} from './grpc.helpers.js';

describe('closeGrpcChannel', () => {
	it('closes the channel without calling a generated close RPC', () => {
		const channel_close = jest.fn();
		const close_rpc = jest.fn();
		closeGrpcChannel({getChannel: () => ({close: channel_close}), close: close_rpc} as unknown as Client);
		expect(channel_close).toHaveBeenCalledTimes(1);
		expect(close_rpc).not.toHaveBeenCalled();
	});

	it('ignores a missing client', () => {
		expect(() => closeGrpcChannel(null)).not.toThrow();
		expect(() => closeGrpcChannel(undefined)).not.toThrow();
	});
});

describe('tryCreateGrpcChannel', () => {
	const channel = {address: 'node:10009', credentials: {} as any, options: undefined};
	let logger: {error: jest.Mock; warn: jest.Mock};

	beforeEach(() => {
		logger = {error: jest.fn(), warn: jest.fn()};
	});

	it('returns the built channel without logging', () => {
		expect(tryCreateGrpcChannel(logger, () => channel)).toBe(channel);
		expect(logger.error).not.toHaveBeenCalled();
		expect(logger.warn).not.toHaveBeenCalled();
	});

	it('logs a credential problem at error and returns null', () => {
		const create = () => {
			throw new CredentialError('LND macaroon', 'Cannot read LND macaroon');
		};
		expect(tryCreateGrpcChannel(logger, create)).toBeNull();
		expect(logger.error).toHaveBeenCalledWith('Cannot read LND macaroon');
		expect(logger.warn).not.toHaveBeenCalled();
	});

	it('logs any other failure at warn and returns null', () => {
		const create = () => {
			throw new Error('Missing RPC host or port, connection cannot be established');
		};
		expect(tryCreateGrpcChannel(logger, create)).toBeNull();
		expect(logger.warn).toHaveBeenCalledWith('Missing RPC host or port, connection cannot be established');
		expect(logger.error).not.toHaveBeenCalled();
	});
});

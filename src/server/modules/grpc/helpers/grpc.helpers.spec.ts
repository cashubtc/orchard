/* Core Dependencies */
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import {type Client, Metadata} from '@grpc/grpc-js';
import {DateTime} from 'luxon';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
/* Local Dependencies */
import {callGrpcUnary, closeGrpcChannel, tryCreateGrpcChannel} from './grpc.helpers.js';

describe('callGrpcUnary', () => {
	it('resolves with the response, sending the metadata and a deadline', async () => {
		const GetInfo = jest.fn((_request: any, _metadata: any, _options: any, callback: any) => callback(null, {alias: 'alice'}));
		const metadata = new Metadata();
		const before = DateTime.now().toMillis();
		await expect(callGrpcUnary({GetInfo} as unknown as Client, 'GetInfo', {a: 1}, 2000, metadata)).resolves.toEqual({alias: 'alice'});
		const [request, sent_metadata, {deadline}] = GetInfo.mock.calls[0];
		expect(request).toEqual({a: 1});
		expect(sent_metadata).toBe(metadata);
		expect(deadline.getTime()).toBeGreaterThanOrEqual(before + 2000);
		expect(deadline.getTime()).toBeLessThanOrEqual(DateTime.now().toMillis() + 2000);
	});

	it('rejects with the service error as it came', async () => {
		const error = Object.assign(new Error('4 DEADLINE_EXCEEDED: Deadline exceeded'), {code: 4});
		const GetInfo = jest.fn((_request: any, _metadata: any, _options: any, callback: any) => callback(error));
		await expect(callGrpcUnary({GetInfo} as unknown as Client, 'GetInfo', {}, 2000, new Metadata())).rejects.toBe(error);
	});
});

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

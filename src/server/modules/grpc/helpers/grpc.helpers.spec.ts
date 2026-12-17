/* Core Dependencies */
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import type {Client} from '@grpc/grpc-js';
/* Local Dependencies */
import {closeGrpcChannel} from './grpc.helpers.js';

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

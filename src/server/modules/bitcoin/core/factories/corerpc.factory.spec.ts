/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {createCoreRpcTarget} from './corerpc.factory.js';

describe('createCoreRpcTarget', () => {
	const config = {type: 'core', host: 'http://127.0.0.1', port: '18443', user: 'rpcuser', pass: 'rpcpass'};

	it('targets the node over http with basic auth', () => {
		expect(createCoreRpcTarget(config)).toEqual({
			url: 'http://127.0.0.1:18443/',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Basic ${Buffer.from('rpcuser:rpcpass').toString('base64')}`,
			},
		});
	});

	it('strips an https scheme from the host, as the node is reached over http', () => {
		expect(createCoreRpcTarget({...config, host: 'https://node'}).url).toBe('http://node:18443/');
	});

	it('refuses a config without a host', () => {
		expect(() => createCoreRpcTarget({...config, host: undefined})).toThrow(
			'Missing Bitcoin RPC host, connection cannot be established',
		);
	});
});

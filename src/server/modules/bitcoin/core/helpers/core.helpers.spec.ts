/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {makeCoreRpcRequest} from './core.helpers.js';

describe('makeCoreRpcRequest', () => {
	const target = {url: 'http://node:8332/', headers: {'Content-Type': 'application/json', Authorization: 'Basic eDp4'}};
	let fetch_service: {fetchWithProxy: jest.Mock};

	beforeEach(() => {
		fetch_service = {fetchWithProxy: jest.fn()};
	});

	it('posts a JSON-RPC call to the target and returns its result', async () => {
		fetch_service.fetchWithProxy.mockResolvedValue({json: jest.fn().mockResolvedValue({result: 7, error: null})});
		await expect(makeCoreRpcRequest(fetch_service as any, target, 'getblockcount', [])).resolves.toBe(7);
		const [url, options] = fetch_service.fetchWithProxy.mock.calls[0];
		expect(url).toBe('http://node:8332/');
		expect(options).toEqual({
			method: 'POST',
			headers: target.headers,
			body: JSON.stringify({jsonrpc: '1.0', id: 'curltext', method: 'getblockcount', params: []}),
			signal: undefined,
		});
	});

	it('names the method and the transport error code when strict', async () => {
		fetch_service.fetchWithProxy.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), {code: 'ECONNREFUSED'}));
		await expect(makeCoreRpcRequest(fetch_service as any, target, 'getblockcount', [], {strict: true})).rejects.toThrow(
			'Bitcoin RPC getblockcount: ECONNREFUSED',
		);
	});

	it('fails without a target, without reaching the network', async () => {
		await expect(makeCoreRpcRequest(fetch_service as any, undefined, 'getblockcount', [])).rejects.toThrow(TypeError);
		expect(fetch_service.fetchWithProxy).not.toHaveBeenCalled();
	});
});

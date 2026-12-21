/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {fetchCashuMintInfo} from './cashumintapi.helpers.js';

describe('fetchCashuMintInfo', () => {
	it('fetches /v1/info under the given URL and returns the parsed body', async () => {
		const fetch_service = {fetchWithProxy: jest.fn().mockResolvedValue({json: jest.fn().mockResolvedValue({name: 'Mint'})})};
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example')).resolves.toEqual({name: 'Mint'});
		expect(fetch_service.fetchWithProxy).toHaveBeenCalledWith('https://mint.example/v1/info', {
			method: 'GET',
			headers: {'Content-Type': 'application/json'},
		});
	});

	it('gives up after its time limit', async () => {
		const timeout = jest.spyOn(AbortSignal, 'timeout');
		const fetch_service = {fetchWithProxy: jest.fn().mockResolvedValue({json: jest.fn().mockResolvedValue({})})};
		await fetchCashuMintInfo(fetch_service as any, 'https://mint.example', {timeout_ms: 5000});
		expect(timeout).toHaveBeenCalledWith(5000);
		expect(fetch_service.fetchWithProxy.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
		timeout.mockRestore();
	});

	it('refuses an error status only when strict', async () => {
		const response = {ok: false, status: 404, json: jest.fn().mockResolvedValue({detail: 'Not Found'})};
		const fetch_service = {fetchWithProxy: jest.fn().mockResolvedValue(response)};
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example')).resolves.toEqual({detail: 'Not Found'});
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example', {strict: true})).rejects.toThrow('HTTP 404');
	});

	it('keeps the body out of the error when strict', async () => {
		const response = {ok: true, status: 200, json: jest.fn(async () => JSON.parse('<html>'))};
		const fetch_service = {fetchWithProxy: jest.fn().mockResolvedValue(response)};
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example')).rejects.toThrow(SyntaxError);
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example', {strict: true})).rejects.toThrow(
			new Error('HTTP 200 without a JSON body'),
		);
	});

	it('propagates a failed request', async () => {
		const fetch_service = {fetchWithProxy: jest.fn().mockRejectedValue(new Error('network'))};
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example')).rejects.toThrow('network');
	});
});

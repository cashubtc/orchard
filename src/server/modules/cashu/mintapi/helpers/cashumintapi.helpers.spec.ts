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

	it('propagates a failed request', async () => {
		const fetch_service = {fetchWithProxy: jest.fn().mockRejectedValue(new Error('network'))};
		await expect(fetchCashuMintInfo(fetch_service as any, 'https://mint.example')).rejects.toThrow('network');
	});
});

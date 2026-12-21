/* Application Dependencies */
import type {FetchService} from '#server/modules/fetch/fetch.service';
/* Native Dependencies */
import type {CashuMintInfo, CashuMintInfoOptions} from '#server/modules/cashu/mintapi/cashumintapi.types';

/** The mint's public info from `/v1/info` under the given URL, failing as its options ask */
export async function fetchCashuMintInfo(
	fetch_service: Pick<FetchService, 'fetchWithProxy'>,
	api_url: string,
	{strict = false, timeout_ms}: CashuMintInfoOptions = {},
): Promise<CashuMintInfo> {
	const response = await fetch_service.fetchWithProxy(`${api_url}/v1/info`, {
		method: 'GET',
		headers: {'Content-Type': 'application/json'},
		signal: timeout_ms ? AbortSignal.timeout(timeout_ms) : undefined,
	});
	if (strict && !response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json().catch((error) => {
		// A parse error quotes the body
		throw strict && error instanceof SyntaxError ? new Error(`HTTP ${response.status} without a JSON body`) : error;
	})) as CashuMintInfo;
}

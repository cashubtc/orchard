/* Application Dependencies */
import type {FetchService} from '#server/modules/fetch/fetch.service';
/* Native Dependencies */
import type {CashuMintInfo} from '#server/modules/cashu/mintapi/cashumintapi.types';

/** The mint's public info from `/v1/info` under the given URL */
export async function fetchCashuMintInfo(fetch_service: Pick<FetchService, 'fetchWithProxy'>, api_url: string): Promise<CashuMintInfo> {
	const response = await fetch_service.fetchWithProxy(`${api_url}/v1/info`, {
		method: 'GET',
		headers: {'Content-Type': 'application/json'},
	});
	return (await response.json()) as CashuMintInfo;
}

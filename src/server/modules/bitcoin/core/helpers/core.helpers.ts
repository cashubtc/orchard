/* Application Dependencies */
import type {FetchService} from '#server/modules/fetch/fetch.service';
/* Native Dependencies */
import type {BitcoinRpcOptions} from '#server/modules/bitcoin/rpc/btcrpc.types';
import type {CoreRpcTarget} from '#server/modules/bitcoin/core/types/core.types';

/** A JSON-RPC call to the node at the target, failing as its options ask */
export async function makeCoreRpcRequest(
	fetch_service: Pick<FetchService, 'fetchWithProxy'>,
	target: CoreRpcTarget,
	method: string,
	params: any,
	{strict = false, timeout_ms}: BitcoinRpcOptions = {},
): Promise<any> {
	const signal = timeout_ms ? AbortSignal.timeout(timeout_ms) : undefined;
	try {
		const response = await fetch_service.fetchWithProxy(target.url, {
			method: 'POST',
			headers: target.headers,
			body: JSON.stringify({jsonrpc: '1.0', id: 'curltext', method, params}),
			signal,
		});
		const result = (await response.json().catch((error) => {
			throw strict && error instanceof SyntaxError ? new Error(`HTTP ${response.status}`) : error;
		})) as {result: any; error: {message: string} | null};
		if (strict && result.error) throw new Error(result.error.message);
		return result.result;
	} catch (error) {
		if (signal?.aborted) throw new Error(`Bitcoin RPC ${method}: timed out after ${timeout_ms}ms`);
		throw strict ? new Error(`Bitcoin RPC ${method}: ${error.code ?? error.message}`) : error;
	}
}

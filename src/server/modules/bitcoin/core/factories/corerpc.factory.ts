/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
/* Native Dependencies */
import type {CoreRpcTarget} from '#server/modules/bitcoin/core/types/core.types';

/** Bitcoin Core's JSON-RPC URL over http and its basic auth header */
export function createCoreRpcTarget(config: Config['bitcoin']): CoreRpcTarget {
	const {host, port, user, pass} = config;
	if (!host) throw new Error('Missing Bitcoin RPC host, connection cannot be established');
	const clean_host = host.replace(/^https?:\/\//, '');
	const auth_string = Buffer.from(`${user}:${pass}`).toString('base64');
	return {
		url: `http://${clean_host}:${port}/`,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Basic ${auth_string}`,
		},
	};
}

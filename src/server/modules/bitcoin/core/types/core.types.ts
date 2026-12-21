/** Bitcoin Core JSON-RPC endpoint and the headers every call sends */
export type CoreRpcTarget = {
	url: string;
	headers: {
		'Content-Type': string;
		Authorization: string;
	};
};

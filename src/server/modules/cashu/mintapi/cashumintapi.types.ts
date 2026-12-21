/** `strict` throws on an error status or a body that is not JSON; `timeout_ms` limits the wait */
export type CashuMintInfoOptions = {
	strict?: boolean;
	timeout_ms?: number;
};

export type CashuMintInfo = {
	name: string;
	pubkey: string;
	version?: string;
	description: string;
	description_long: string;
	contact: CashuContact[];
	motd: string;
	icon_url: string;
	urls: string[];
	time: number;
	tos_url: string;
	nuts: {
		4: {
			methods: Record<string, CashuNut4Method>;
			disabled: boolean;
		};
		5: {
			methods: Record<string, CashuNut5Method>;
			disabled: boolean;
		};
		7?: {
			supported: boolean;
		};
		8?: {
			supported: boolean;
		};
		9?: {
			supported: boolean;
		};
		10?: {
			supported: boolean;
		};
		11?: {
			supported: boolean;
		};
		12?: {
			supported: boolean;
		};
		14?: {
			supported: boolean;
		};
		15?: {
			methods: Record<string, CashuNut15Method>;
		};
		17?: {
			supported: Record<string, CashuNutSupported>;
		};
		19?: {
			cached_endpoints: Record<string, CashuCachedEndpoint>;
			ttl: number;
		};
		20?: {
			supported: boolean;
		};
		21?: {
			openid_discovery: string;
			client_id: string;
			protected_endpoints: CashuProtectedEndpoint[];
		};
		22?: {
			bat_max_mint: number;
			protected_endpoints: CashuProtectedEndpoint[];
		};
		29?: {
			max_batch_size?: number;
			methods?: string[];
		};
	};
};

export type CashuContact = {
	method: string;
	info: string;
};

export type CashuNut4Method = {
	method: string;
	unit: string;
	description: boolean;
	min_amount?: number;
	max_amount?: number;
	options?: CashuNut4MethodOptions;
};

export type CashuNut4MethodOptions = {
	confirmations?: number;
	description?: boolean;
};

export type CashuNut5Method = {
	method: string;
	unit: string;
	amountless?: boolean;
	min_amount?: number;
	max_amount?: number;
	options?: CashuNut5MethodOptions;
};

export type CashuNut5MethodOptions = {
	amountless?: boolean;
};

export type CashuNut15Method = {
	method: string;
	unit: string;
};

export type CashuNutSupported = {
	method: string;
	unit: string;
	commands?: string[];
};

export type CashuCachedEndpoint = {
	method: string;
	path: string;
};

export type CashuProtectedEndpoint = {
	method: string;
	path: string;
};

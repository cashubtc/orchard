/** NUT-06 `/v1/info` shape, narrowed to the fields the dashboard's mint
 *  cards render. The full Cashu spec includes `pubkey`, etc. — add
 *  fields here as specs need them. `urls` is optional in NUT-06 and
 *  null/missing on fixtures that don't advertise public URLs. */
export type MintNutInfo = {
	name?: string | null;
	description?: string | null;
	description_long?: string | null;
	icon_url?: string | null;
	motd?: string | null;
	urls?: string[] | null;
	contact?: Array<{method: string; info: string}> | null;
	version?: string;
	nuts?: MintNutsBlock;
};

/** NUT-04 / NUT-05 method entry. The mint daemon emits `min_amount` and
 *  `max_amount` as numbers when bounded and `null` when unbounded (cdk
 *  publishes both; nutshell publishes neither and the orc-mint-general-config
 *  card falls back to `1` for min and `∞` for max). */
export type MintNutLimitMethod = {
	method: string;
	unit: string;
	min_amount?: number | null;
	max_amount?: number | null;
	options?: {confirmations?: number};
};

/** NUT-04 minting / NUT-05 melting block. `disabled: true` flips the
 *  status pill and the chip dot palette in `orc-mint-general-config`. */
export type MintNutLimitBlock = {
	disabled: boolean;
	methods: MintNutLimitMethod[];
};

/** The `nuts` map on `/v1/info`, keyed by NUT number as a string (`"4"`).
 *  NUT-04 / NUT-05 are mandatory; every other key varies in shape, so it stays `unknown`. */
export type MintNutsBlock = {
	'4': MintNutLimitBlock;
	'5': MintNutLimitBlock;
	[key: string]: unknown;
};

/** cdk `WalletService.GetBalance` outcome: the spendable sats, or the mint's
 *  own refusal (e.g. no on-chain wallet configured) verbatim. */
export type MintWalletBalance = {sat: number; error: null} | {sat: null; error: string};

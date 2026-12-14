/* Types returned by the barkd REST API (bark-rest 0.7.x). Field names follow the wire format. */

export type ArkInfo = {
	network: string;
	server_pubkey: string;
	round_interval: string;
	vtxo_expiry_delta: number;
	vtxo_exit_delta: number;
	min_board_amount_sat: number;
	max_vtxo_amount: number;
	required_board_confirmations: number;
	offboard_feerate_sat_per_kvb: number;
	tos_link?: string | null;
};

export type ArkBalance = {
	spendable_sat: number;
	pending_lightning_send_sat: number;
	claimable_lightning_receive_sat: number;
	pending_in_round_sat: number;
	pending_board_sat: number;
	pending_exit_sat?: number | null;
};

export type ArkOnchainBalance = {
	total_sat: number;
	confirmed_sat: number;
	trusted_pending_sat: number;
	untrusted_pending_sat: number;
	immature_sat: number;
	trusted_spendable_sat: number;
};

export type ArkPaymentMethod = {
	type: string;
	value: string;
};

export type ArkMovementDestination = {
	destination: ArkPaymentMethod;
	amount_sat: number;
};

export type ArkMovement = {
	id: number;
	status: 'pending' | 'successful' | 'failed' | 'canceled';
	subsystem: {name: string; kind: string};
	metadata?: Record<string, unknown> | null;
	intended_balance_sat: number;
	effective_balance_sat: number;
	offchain_fee_sat: number;
	sent_to: ArkMovementDestination[];
	received_on: ArkMovementDestination[];
	input_vtxos: string[];
	output_vtxos: string[];
	exited_vtxos: string[];
	time: {created_at: string; updated_at: string; completed_at?: string | null};
};

export type ArkVtxo = {
	id: string;
	amount_sat: number;
	expiry_height: number;
	exit_depth?: number | null;
	policy_type: string;
	chain_anchor: string;
	state: {type: string};
};

export type ArkInvoice = {
	invoice: string;
};

export type ArkLightningPayment = {
	message: string;
	payment_hash?: string | null;
};

export type ArkPendingBoard = {
	amount_sat: number;
	movement_id: number;
	funding_tx: {txid: string; tx: string};
	vtxos: string[];
};

export type ArkOffboard = {
	offboard_txid: string;
};

export type ArkAddress = {
	address: string;
};

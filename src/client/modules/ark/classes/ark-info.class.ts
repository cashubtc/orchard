/* Shared Dependencies */
import {OrchardArkInfo} from '@shared/generated.types';

export class ArkInfo implements OrchardArkInfo {
	public network: string;
	public server_pubkey: string;
	public round_interval: string;
	public vtxo_expiry_delta: number;
	public vtxo_exit_delta: number;
	public min_board_amount_sat: number;
	public required_board_confirmations: number;

	constructor(oai: OrchardArkInfo) {
		this.network = oai.network;
		this.server_pubkey = oai.server_pubkey;
		this.round_interval = oai.round_interval;
		this.vtxo_expiry_delta = oai.vtxo_expiry_delta;
		this.vtxo_exit_delta = oai.vtxo_exit_delta;
		this.min_board_amount_sat = oai.min_board_amount_sat;
		this.required_board_confirmations = oai.required_board_confirmations;
	}
}

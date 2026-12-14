/* Shared Dependencies */
import {OrchardArkBalance} from '@shared/generated.types';

export class ArkBalance implements OrchardArkBalance {
	public spendable_sat: number;
	public pending_lightning_send_sat: number;
	public claimable_lightning_receive_sat: number;
	public pending_in_round_sat: number;
	public pending_board_sat: number;
	public pending_exit_sat: number;
	public onchain_total_sat: number;
	public onchain_confirmed_sat: number;

	/** Off-chain funds on their way in or out, not yet spendable */
	public get pending_sat(): number {
		return (
			this.pending_lightning_send_sat +
			this.claimable_lightning_receive_sat +
			this.pending_in_round_sat +
			this.pending_board_sat +
			this.pending_exit_sat
		);
	}

	/** On-chain funds still waiting for confirmation */
	public get onchain_unconfirmed_sat(): number {
		return Math.max(this.onchain_total_sat - this.onchain_confirmed_sat, 0);
	}

	constructor(oab: OrchardArkBalance) {
		this.spendable_sat = oab.spendable_sat;
		this.pending_lightning_send_sat = oab.pending_lightning_send_sat;
		this.claimable_lightning_receive_sat = oab.claimable_lightning_receive_sat;
		this.pending_in_round_sat = oab.pending_in_round_sat;
		this.pending_board_sat = oab.pending_board_sat;
		this.pending_exit_sat = oab.pending_exit_sat;
		this.onchain_total_sat = oab.onchain_total_sat;
		this.onchain_confirmed_sat = oab.onchain_confirmed_sat;
	}
}

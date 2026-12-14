/* Core Dependencies */
import {Field, Float, ObjectType} from '@nestjs/graphql';
/* Application Dependencies */
import type {ArkBalance, ArkOnchainBalance} from '#server/modules/ark/ark/ark.types';

@ObjectType({description: 'Balance of the Ark wallet, off-chain (VTXOs) and on-chain'})
export class OrchardArkBalance {
	@Field(() => Float, {description: 'Spendable off-chain balance, in sats'})
	spendable_sat: number;

	@Field(() => Float, {description: 'Outgoing Lightning payments not yet settled, in sats'})
	pending_lightning_send_sat: number;

	@Field(() => Float, {description: 'Incoming Lightning payments ready to be claimed, in sats'})
	claimable_lightning_receive_sat: number;

	@Field(() => Float, {description: 'Funds taking part in a round, in sats'})
	pending_in_round_sat: number;

	@Field(() => Float, {description: 'Boards waiting for confirmations, in sats'})
	pending_board_sat: number;

	@Field(() => Float, {description: 'Funds in unilateral exit, in sats'})
	pending_exit_sat: number;

	@Field(() => Float, {description: 'Total on-chain balance of the wallet, in sats'})
	onchain_total_sat: number;

	@Field(() => Float, {description: 'Confirmed on-chain balance of the wallet, in sats'})
	onchain_confirmed_sat: number;

	constructor(balance: ArkBalance, onchain: ArkOnchainBalance | null) {
		this.spendable_sat = balance.spendable_sat;
		this.pending_lightning_send_sat = balance.pending_lightning_send_sat;
		this.claimable_lightning_receive_sat = balance.claimable_lightning_receive_sat;
		this.pending_in_round_sat = balance.pending_in_round_sat;
		this.pending_board_sat = balance.pending_board_sat;
		this.pending_exit_sat = balance.pending_exit_sat ?? 0;
		this.onchain_total_sat = onchain?.total_sat ?? 0;
		this.onchain_confirmed_sat = onchain?.confirmed_sat ?? 0;
	}
}

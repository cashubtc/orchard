/* Core Dependencies */
import {Field, Int, ObjectType} from '@nestjs/graphql';
/* Application Dependencies */
import type {ArkInfo} from '#server/modules/ark/ark/ark.types';

@ObjectType({description: 'Ark server parameters the wallet is connected to'})
export class OrchardArkInfo {
	@Field(() => String, {description: 'Bitcoin network of the Ark server'})
	network: string;

	@Field(() => String, {description: 'Ark server public key'})
	server_pubkey: string;

	@Field(() => String, {description: 'Interval between rounds, as reported by the server'})
	round_interval: string;

	@Field(() => Int, {description: 'Blocks until a new VTXO expires'})
	vtxo_expiry_delta: number;

	@Field(() => Int, {description: 'Exit timelock of VTXOs, in blocks'})
	vtxo_exit_delta: number;

	@Field(() => Int, {description: 'Smallest amount that can be boarded, in sats'})
	min_board_amount_sat: number;

	@Field(() => Int, {description: 'On-chain confirmations required before a board is usable'})
	required_board_confirmations: number;

	constructor(info: ArkInfo) {
		this.network = info.network;
		this.server_pubkey = info.server_pubkey;
		this.round_interval = info.round_interval;
		this.vtxo_expiry_delta = info.vtxo_expiry_delta;
		this.vtxo_exit_delta = info.vtxo_exit_delta;
		this.min_board_amount_sat = info.min_board_amount_sat;
		this.required_board_confirmations = info.required_board_confirmations;
	}
}

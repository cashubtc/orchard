/* Core Dependencies */
import {InputType, Field, Int} from '@nestjs/graphql';

@InputType({description: 'Create a Lightning invoice paid into the Ark wallet'})
export class ArkLightningInvoiceInput {
	@Field(() => Int, {description: 'Amount to request, in sats'})
	amount_sat: number;

	@Field(() => String, {nullable: true, description: 'Invoice description'})
	description?: string;
}

@InputType({description: 'Pay a Lightning destination from the Ark wallet'})
export class ArkLightningPayInput {
	@Field(() => String, {description: 'BOLT11 invoice, BOLT12 offer, lightning address or LNURL'})
	destination: string;

	@Field(() => Int, {nullable: true, description: 'Amount in sats; required for lightning addresses, LNURL and amountless invoices'})
	amount_sat?: number;
}

@InputType({description: 'Board on-chain funds into Ark'})
export class ArkBoardInput {
	@Field(() => Int, {nullable: true, description: 'Amount to board, in sats; omit to board the whole on-chain balance'})
	amount_sat?: number;
}

@InputType({description: 'Send an amount on-chain out of the Ark balance'})
export class ArkSendOnchainInput {
	@Field(() => String, {description: 'Bitcoin address'})
	destination: string;

	@Field(() => Int, {description: 'Amount to send, in sats'})
	amount_sat: number;
}

@InputType({description: 'Offboard every VTXO'})
export class ArkOffboardAllInput {
	@Field(() => String, {nullable: true, description: "Bitcoin address; omit to offboard to the wallet's own on-chain wallet"})
	address?: string;
}

/* Core Dependencies */
import {Field, Float, Int, ObjectType} from '@nestjs/graphql';

@ObjectType({description: 'A Lightning invoice created by the Ark wallet'})
export class OrchardArkInvoice {
	@Field(() => String, {description: 'BOLT11 invoice'})
	invoice: string;

	constructor(invoice: string) {
		this.invoice = invoice;
	}
}

@ObjectType({description: 'Result of a Lightning payment from the Ark wallet'})
export class OrchardArkLightningPayment {
	@Field(() => String, {description: 'Status message from the wallet'})
	message: string;

	@Field(() => String, {nullable: true, description: 'Payment hash, when known'})
	payment_hash: string | null;

	constructor(message: string, payment_hash: string | null | undefined) {
		this.message = message;
		this.payment_hash = payment_hash ?? null;
	}
}

@ObjectType({description: 'A board waiting for on-chain confirmation'})
export class OrchardArkBoard {
	@Field(() => Float, {description: 'Amount boarded, in sats'})
	amount_sat: number;

	@Field(() => Int, {description: 'Movement id of the board'})
	movement_id: number;

	@Field(() => String, {description: 'Funding transaction id'})
	funding_txid: string;

	constructor(amount_sat: number, movement_id: number, funding_txid: string) {
		this.amount_sat = amount_sat;
		this.movement_id = movement_id;
		this.funding_txid = funding_txid;
	}
}

@ObjectType({description: 'An on-chain transaction sent out of the Ark wallet'})
export class OrchardArkOnchainSend {
	@Field(() => String, {description: 'Transaction id'})
	txid: string;

	constructor(txid: string) {
		this.txid = txid;
	}
}

@ObjectType({description: 'An on-chain address of the Ark wallet'})
export class OrchardArkAddress {
	@Field(() => String, {description: 'Bitcoin address'})
	address: string;

	constructor(address: string) {
		this.address = address;
	}
}

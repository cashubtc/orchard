/* Shared Dependencies */
import {OrchardEcashMeltQuote, OrchardEcashMeltQuoteFee} from '@shared/generated.types';

export class EcashMeltQuote implements OrchardEcashMeltQuote {
	quote_id: string;
	amount: number;
	amount_msat: number | null;
	expiry: number | null;
	balance: number;
	fees: EcashMeltQuoteFee[];

	constructor(oemq: OrchardEcashMeltQuote) {
		this.quote_id = oemq.quote_id;
		this.amount = oemq.amount;
		this.amount_msat = oemq.amount_msat ?? null;
		this.expiry = oemq.expiry ?? null;
		this.balance = oemq.balance;
		this.fees = oemq.fees.map((fee) => new EcashMeltQuoteFee(fee));
	}
}

/** One way to pay a melt quote: Lightning has one, onchain one per speed */
export class EcashMeltQuoteFee implements OrchardEcashMeltQuoteFee {
	fee_index: number | null;
	estimated_blocks: number | null;
	fee: number;
	total: number;
	sufficient: boolean;

	constructor(oemqf: OrchardEcashMeltQuoteFee) {
		this.fee_index = oemqf.fee_index ?? null;
		this.estimated_blocks = oemqf.estimated_blocks ?? null;
		this.fee = oemqf.fee;
		this.total = oemqf.total;
		this.sufficient = oemqf.sufficient;
	}
}

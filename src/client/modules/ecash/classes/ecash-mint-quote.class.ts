/* Shared Dependencies */
import {OrchardEcashMintQuote, OrchardEcashMintQuoteDeposit} from '@shared/generated.types';

export class EcashMintQuote implements OrchardEcashMintQuote {
	id: string;
	mint_id: string;
	method: string;
	unit: string;
	request: string;
	amount: number | null;
	description: string | null;
	expiry: number | null;
	amount_paid: number;
	received: number;
	payments: number;
	final: boolean;
	latest: boolean;
	deposits: OrchardEcashMintQuoteDeposit[];
	created_at: number;
	updated_at: number;

	constructor(oemq: OrchardEcashMintQuote) {
		this.id = oemq.id;
		this.mint_id = oemq.mint_id;
		this.method = oemq.method;
		this.unit = oemq.unit;
		this.request = oemq.request;
		this.amount = oemq.amount ?? null;
		this.description = oemq.description ?? null;
		this.expiry = oemq.expiry ?? null;
		this.amount_paid = oemq.amount_paid;
		this.received = oemq.received;
		this.payments = oemq.payments;
		this.final = oemq.final;
		this.latest = oemq.latest;
		this.deposits = oemq.deposits;
		this.created_at = oemq.created_at;
		this.updated_at = oemq.updated_at;
	}
}

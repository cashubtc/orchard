/* Vendor Dependencies */
import {
	Amount,
	type CompleteMeltOptions,
	type MeltQuoteBolt11Response,
	type MeltQuoteOnchainResponse,
	type MintInfo,
	type Wallet,
} from '@cashu/cashu-ts';
/* Application Dependencies */
import {msatPerUnit} from '#server/modules/cashu/cashu.helpers';
/* Native Dependencies */
import {walletError} from '#server/modules/cashu/wallet/helpers/cashuwalleterror.helpers';
import {methodMaxAmount} from '#server/modules/cashu/wallet/helpers/cashuwalletmethod.helpers';
import {quoteExpiry} from '#server/modules/cashu/wallet/helpers/cashuwalletquote.helpers';
import type {
	CashuWalletMeltQuote,
	CashuWalletMeltQuoteReserve,
	CashuWalletMeltQuoteResponse,
} from '#server/modules/cashu/wallet/cashuwallet.types';

const MSAT_PER_SAT = 1000;
/** What Lightning Max prices first from a unit that isn't bitcoin, to learn the mint's rate */
const RATE_PROBE_MSAT = 10_000 * MSAT_PER_SAT;

/** How a payment method pays out: its melt quote calls, the amount it's asked in, the reserves a quote holds, the proof it was paid, the NUT-17 subscription that watches it (none: polled) and whether its payments confirm onchain; each method overrides only where it differs */
export abstract class CashuWalletMeltQuoteMethod<TQuote extends CashuWalletMeltQuoteResponse = CashuWalletMeltQuoteResponse> {
	abstract readonly method: 'bolt11' | 'bolt12' | 'onchain';
	abstract readonly amount: 'required' | 'optional';
	abstract readonly amount_field: 'amount' | 'amount_msat';
	readonly socket_kind: 'bolt11_melt_quote' | null = null;
	readonly tracks_chain: boolean = false;

	/** The payout rules for a payment method, or null when the wallet can't pay by it */
	static find(method: string): CashuWalletMeltQuoteMethod | null {
		return Object.hasOwn(MELT_QUOTE_METHODS, method) ? MELT_QUOTE_METHODS[method as keyof typeof MELT_QUOTE_METHODS] : null;
	}

	/** The method's melt quote call, for an amount in the method's own terms when the request leaves it open */
	protected abstract create(wallet: Wallet, request: string, amount: number | null): Promise<TQuote>;

	/** The mint's current view of a melt quote */
	public check(wallet: Wallet, quote_id: string): Promise<TQuote> {
		return wallet.checkMeltQuote<TQuote>(this.method, quote_id);
	}

	/** What the mint holds back to pay a quote, one entry per way it offers to pay */
	abstract reserves(quote: TQuote): CashuWalletMeltQuoteReserve[];

	/** What shows the mint paid a quote, once it has: a preimage or an outpoint */
	abstract paymentProof(quote: TQuote): string | null;

	/** Ask the mint what paying a request costs, with the msat asked when the request is a Lightning one that sets none */
	async quote(wallet: Wallet, request: string, amount: number | null): Promise<CashuWalletMeltQuote> {
		const quote = await this.create(wallet, request, amount);
		return {
			quote_id: quote.quote,
			amount: quote.amount.toNumber(),
			amount_msat: this.amount_field === 'amount_msat' ? amount : null,
			expiry: quoteExpiry(quote),
			reserves: this.reserves(quote),
		};
	}

	/** The reserve for the way chosen to pay a quote: Lightning's one takes no fee_index, each onchain speed has its own */
	public reserve(quote: TQuote, fee_index: number | null): number {
		const way = this.reserves(quote).find((reserve) => reserve.fee_index === fee_index);
		if (!way) throw walletError(fee_index === null ? `Pick a speed for ${this.method}` : `No speed ${fee_index} for this melt quote`);
		return way.fee_reserve;
	}

	/** How the wallet asks the mint to pay: without holding the request open on the payment, where the mint allows */
	public meltOptions(_fee_index: number | null): CompleteMeltOptions {
		return {preferAsync: true};
	}

	/** Most one payment by the method may be at this mint for the unit, when the mint sets a limit */
	public maxAmount(info: MintInfo, unit: string): number {
		return methodMaxAmount(info, 5, this.method, unit);
	}

	/** What Max asks for first, in the method's terms, to spend a budget in the wallet's unit */
	public async maxStart(_wallet: Wallet, _request: string, budget: number): Promise<number> {
		return budget;
	}

	/** What Max asks for next, in the method's terms: the last ask shrunk by the share of its quote that fits */
	public scaleAmount(amount: number, fitting: number, quoted: number): number {
		return Amount.from(amount).floorPercent(fitting, quoted).toNumber();
	}
}

/** Lightning invoices and offers: one fee reserve, a preimage once paid, and amounts named in msat whatever the unit, as NUT-23 and NUT-25 ask */
abstract class CashuWalletLightningMeltQuoteMethod extends CashuWalletMeltQuoteMethod<MeltQuoteBolt11Response> {
	readonly amount = 'optional';
	readonly amount_field = 'amount_msat';

	/** The method's melt quote call, for an amount in msat */
	protected abstract createInMsat(wallet: Wallet, request: string, amount_msat?: number): Promise<MeltQuoteBolt11Response>;

	/** Checks an amount as a whole number of msat first */
	protected create(wallet: Wallet, request: string, amount_msat: number | null): Promise<MeltQuoteBolt11Response> {
		return this.createInMsat(wallet, request, amount_msat === null ? undefined : Amount.from(amount_msat).toNumber());
	}

	/** One fee reserve, with no speeds to pick from */
	public reserves(quote: MeltQuoteBolt11Response): CashuWalletMeltQuoteReserve[] {
		return [{fee_index: null, estimated_blocks: null, fee_reserve: quote.fee_reserve.toNumber()}];
	}

	/** The payment preimage */
	public paymentProof(quote: MeltQuoteBolt11Response): string | null {
		return quote.payment_preimage ?? null;
	}

	/** The budget in whole sats from a bitcoin unit; from any other unit, priced by what the mint asks for a probe amount with its fee reserve, so the first ask leaves room for its own */
	public async maxStart(wallet: Wallet, request: string, budget: number): Promise<number> {
		const per_unit = msatPerUnit(wallet.unit);
		if (per_unit !== null) return toWholeSats(budget * per_unit);
		const probe = await this.create(wallet, request, RATE_PROBE_MSAT);
		return this.scaleAmount(RATE_PROBE_MSAT, budget, probe.amount.toNumber() + probe.fee_reserve.toNumber());
	}

	/** In whole sats */
	public scaleAmount(amount: number, fitting: number, quoted: number): number {
		return toWholeSats(super.scaleAmount(amount, fitting, quoted));
	}
}

/** Lightning invoices; an amount only for those that set none */
export class CashuWalletBolt11MeltQuoteMethod extends CashuWalletLightningMeltQuoteMethod {
	readonly method = 'bolt11';
	readonly socket_kind = 'bolt11_melt_quote';

	/** A bolt11 melt quote, with an amount in msat for an invoice that sets none */
	protected createInMsat(wallet: Wallet, request: string, amount_msat?: number): Promise<MeltQuoteBolt11Response> {
		return wallet.createMeltQuoteBolt11(request, amount_msat);
	}

	/** cashu-ts's own call, which also checks the quote's amount against the invoice's */
	public check(wallet: Wallet, quote_id: string): Promise<MeltQuoteBolt11Response> {
		return wallet.checkMeltQuoteBolt11(quote_id);
	}
}

/** Lightning offers; an amount only for those that set none */
export class CashuWalletBolt12MeltQuoteMethod extends CashuWalletLightningMeltQuoteMethod {
	readonly method = 'bolt12';

	/** A bolt12 melt quote, with an amount in msat for an offer that sets none */
	protected createInMsat(wallet: Wallet, request: string, amount_msat?: number): Promise<MeltQuoteBolt11Response> {
		return wallet.createMeltQuoteBolt12(request, amount_msat);
	}
}

/** Addresses, always for an amount in the unit, as NUT-30 asks; the mint offers a reserve per confirmation speed and pays to an outpoint */
export class CashuWalletOnchainMeltQuoteMethod extends CashuWalletMeltQuoteMethod<MeltQuoteOnchainResponse> {
	readonly method = 'onchain';
	readonly amount = 'required';
	readonly amount_field = 'amount';
	readonly tracks_chain = true;

	/** An onchain melt quote, always for an amount in the unit */
	protected create(wallet: Wallet, request: string, amount: number | null): Promise<MeltQuoteOnchainResponse> {
		return wallet.createMeltQuoteOnchain(request, amount!);
	}

	/** One reserve per confirmation speed the mint offers */
	public reserves(quote: MeltQuoteOnchainResponse): CashuWalletMeltQuoteReserve[] {
		return quote.fee_options.map(({fee_index, estimated_blocks, fee_reserve}) => ({
			fee_index,
			estimated_blocks: Number.isInteger(estimated_blocks) ? estimated_blocks : null,
			fee_reserve: fee_reserve.toNumber(),
		}));
	}

	/** The outpoint the mint paid to */
	public paymentProof(quote: MeltQuoteOnchainResponse): string | null {
		return quote.outpoint ?? null;
	}

	/** The chosen speed goes with the melt */
	public meltOptions(fee_index: number | null): CompleteMeltOptions {
		return {...super.meltOptions(fee_index), extraPayload: {fee_index}};
	}
}

/** An msat amount rounded down to whole sats */
function toWholeSats(amount_msat: number): number {
	return Math.floor(amount_msat / MSAT_PER_SAT) * MSAT_PER_SAT;
}

/** The payment methods a wallet pays out by; kept with the classes so nothing else can create them before they're defined */
const MELT_QUOTE_METHODS: Readonly<Record<'bolt11' | 'bolt12' | 'onchain', CashuWalletMeltQuoteMethod>> = {
	bolt11: new CashuWalletBolt11MeltQuoteMethod(),
	bolt12: new CashuWalletBolt12MeltQuoteMethod(),
	onchain: new CashuWalletOnchainMeltQuoteMethod(),
};

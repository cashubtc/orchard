/* Vendor Dependencies */
import type {MintInfo, Wallet} from '@cashu/cashu-ts';
/* Native Dependencies */
import {methodMaxAmount, methodMinAmount, methodSetting} from '#server/modules/cashu/wallet/helpers/cashuwalletmethod.helpers';
import type {CashuWalletMintQuote} from '#server/modules/cashu/wallet/mintquote/cashuwalletmintquote.entity';
import type {CashuWalletDepositRules, CashuWalletMintQuoteResponse} from '#server/modules/cashu/wallet/cashuwallet.types';

const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const NO_EXPIRY_WINDOW = 30 * DAY;

/** How a payment method receives: its mint quote call, the rules its mint quotes follow and the NUT-17 subscription that watches them (none: polled); each method overrides only where it differs */
export abstract class CashuWalletMintQuoteMethod {
	abstract readonly method: 'bolt11' | 'bolt12' | 'onchain';
	abstract readonly amount: 'required' | 'optional' | 'none';
	readonly reusable: boolean = true;
	readonly socket_kind: 'bolt11_mint_quote' | null = null;
	protected readonly grace_seconds: number = HOUR;

	/** The receive rules for a payment method, or null when the wallet can't receive by it */
	static find(method: string): CashuWalletMintQuoteMethod | null {
		return Object.hasOwn(MINT_QUOTE_METHODS, method) ? MINT_QUOTE_METHODS[method as keyof typeof MINT_QUOTE_METHODS] : null;
	}

	/** Ask the mint for a quote, locked to the pubkey when one is given */
	abstract create(
		wallet: Wallet,
		pubkey: string | null,
		amount: number | null,
		description?: string,
	): Promise<CashuWalletMintQuoteResponse>;

	/** Whether its quotes are NUT-20 locked at this mint; the method requires it */
	public locks(_info: MintInfo): boolean {
		return true;
	}

	/** Whether the mint puts a description on its quotes for the unit */
	public describes(_info: MintInfo, _unit: string): boolean {
		return false;
	}

	/** Most one mint from its quotes may be at this mint for the unit, when the mint sets a limit */
	public maxAmount(info: MintInfo, unit: string): number {
		return methodMaxAmount(info, 4, this.method, unit);
	}

	/** How the mint credits deposits to its quotes, when Orchard follows them onchain; null when it doesn't */
	public depositRules(_info: MintInfo, _unit: string): CashuWalletDepositRules | null {
		return null;
	}

	/** What's owed: everything paid and not yet minted */
	public mintable(quote: Pick<CashuWalletMintQuote, 'amount' | 'amount_paid'>, issued: number): number {
		return Math.max(0, quote.amount_paid - issued);
	}

	/** Whether a quote can take no more payments once this much is minted from it; a reusable one never is */
	public isComplete(_quote: Pick<CashuWalletMintQuote, 'amount'>, _issued: number): boolean {
		return false;
	}

	/** Until when a quote is checked for payments: its expiry, or 30 days from `since` when it has none, plus the method's grace */
	public checkUntil(expiry: number | null, since: number): number {
		return (expiry ?? since + NO_EXPIRY_WINDOW) + this.grace_seconds;
	}

	/** Whether a quote can be handed out again, reused or shown on the receive screen: it never expires or has more than an hour left */
	public canHandOut(quote: Pick<CashuWalletMintQuote, 'expiry' | 'amount_paid'>, now: number): boolean {
		return quote.expiry === null || quote.expiry - now > HOUR;
	}
}

/** One-off invoices for a fixed amount, minted in full once paid; NUT-20 locked when the mint supports it */
export class CashuWalletBolt11MintQuoteMethod extends CashuWalletMintQuoteMethod {
	readonly method = 'bolt11';
	readonly amount = 'required';
	readonly reusable = false;
	readonly socket_kind = 'bolt11_mint_quote';

	/** An invoice for the amount, NUT-20 locked when given a pubkey */
	public create(
		wallet: Wallet,
		pubkey: string | null,
		amount: number | null,
		description?: string,
	): Promise<CashuWalletMintQuoteResponse> {
		return pubkey ? wallet.createLockedMintQuote(amount!, pubkey, description) : wallet.createMintQuoteBolt11(amount!, description);
	}

	/** When the mint supports NUT-20 */
	public locks(info: MintInfo): boolean {
		return info.isSupported(20).supported;
	}

	/** When the mint advertises descriptions for bolt11 in the unit */
	public describes(info: MintInfo, unit: string): boolean {
		return info.supportsNut04Description(this.method, unit);
	}

	/** Its amount once paid in full and not yet minted, else nothing */
	public mintable(quote: Pick<CashuWalletMintQuote, 'amount' | 'amount_paid'>, issued: number): number {
		return quote.amount !== null && quote.amount_paid >= quote.amount && issued < quote.amount ? quote.amount : 0;
	}

	/** Once its amount is minted */
	public isComplete(quote: Pick<CashuWalletMintQuote, 'amount'>, issued: number): boolean {
		return quote.amount !== null && issued >= quote.amount;
	}
}

/** Reusable offers for any amount or a fixed one; every payment is minted */
export class CashuWalletBolt12MintQuoteMethod extends CashuWalletMintQuoteMethod {
	readonly method = 'bolt12';
	readonly amount = 'optional';

	/** A locked offer, for the amount when one is given, else any */
	public create(
		wallet: Wallet,
		pubkey: string | null,
		amount: number | null,
		description?: string,
	): Promise<CashuWalletMintQuoteResponse> {
		return wallet.createMintQuoteBolt12(pubkey!, {amount: amount ?? undefined, description});
	}

	/** When the mint advertises descriptions for bolt12 in the unit */
	public describes(info: MintInfo, unit: string): boolean {
		return info.supportsNut04Description(this.method, unit);
	}
}

/** Reusable addresses; the mint keeps crediting deposits it saw before expiry while they confirm, and a paid address makes way for a fresh one */
export class CashuWalletOnchainMintQuoteMethod extends CashuWalletMintQuoteMethod {
	readonly method = 'onchain';
	readonly amount = 'none';
	protected readonly grace_seconds = 7 * DAY;

	/** A locked address */
	public create(wallet: Wallet, pubkey: string | null): Promise<CashuWalletMintQuoteResponse> {
		return wallet.createMintQuoteOnchain(pubkey!);
	}

	/** Only while nothing has been paid to it */
	public canHandOut(quote: Pick<CashuWalletMintQuote, 'expiry' | 'amount_paid'>, now: number): boolean {
		return quote.amount_paid === 0 && super.canHandOut(quote, now);
	}

	/** The confirmation count and per-deposit minimum the mint publishes, while the count is more than one and in sat, the unit chain amounts are in; at one the mint credits a deposit as soon as Orchard could see it */
	public depositRules(info: MintInfo, unit: string): CashuWalletDepositRules | null {
		const required = methodSetting(info, 4, this.method, unit)?.options?.confirmations ?? 0;
		return unit === 'sat' && required > 1 ? {required, min_amount: methodMinAmount(info, 4, this.method, unit)} : null;
	}
}

/** The payment methods a wallet receives on; kept with the classes so nothing else can create them before they're defined */
const MINT_QUOTE_METHODS: Readonly<Record<'bolt11' | 'bolt12' | 'onchain', CashuWalletMintQuoteMethod>> = {
	bolt11: new CashuWalletBolt11MintQuoteMethod(),
	bolt12: new CashuWalletBolt12MintQuoteMethod(),
	onchain: new CashuWalletOnchainMintQuoteMethod(),
};

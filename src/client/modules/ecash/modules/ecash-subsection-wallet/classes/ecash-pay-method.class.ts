/* Application Dependencies */
import {fromMsat, getUnitMeta, toMsat} from '@client/modules/local/helpers/unit.helpers';
import type {PaymentBolt11, PaymentBolt12, PaymentDecoded, PaymentOnchain} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import type {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import type {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import type {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {getEcashRequestPrice} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-send.helpers';
import {ECASH_PAY_TITLES} from '@client/modules/ecash/modules/ecash-subsection-wallet/constants/ecash-subsection-wallet.constants';
import type {
	EcashActivityProgress,
	EcashAmountLimits,
	EcashPayAmountArgs,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/** How a payment by a method takes its amount and reads: the unit it's typed in, the quote field it's asked in, and the words for paying it; each method overrides only where it differs */
export abstract class EcashPayMethod<TOption extends PaymentDecoded = PaymentDecoded> {
	/** The melt quote field the amount is asked in */
	abstract readonly amount_field: keyof EcashPayAmountArgs;
	/** The word the button pays with */
	readonly verb: string = 'Pay';
	/** How the payment reads as it goes: done, still going, or failed */
	readonly titles: Readonly<Record<EcashActivityProgress, string>> = ECASH_PAY_TITLES;
	readonly fee_label: string = 'Fee';
	/** A pending payment has gone out and waits for blocks, rather than still being paid */
	readonly confirms: boolean = false;

	/** The methods the wallet pays by, in the order the method list shows them */
	static get kinds(): PaymentDecoded['kind'][] {
		return Object.keys(PAY_METHODS) as PaymentDecoded['kind'][];
	}

	/** The rules for a payment method a reading can be paid by */
	static of(kind: PaymentDecoded['kind']): EcashPayMethod {
		return PAY_METHODS[kind];
	}

	/** The rules for an operation's payment method, or null when it isn't one the wallet pays by */
	static find(method: string | null): EcashPayMethod | null {
		return method !== null && Object.hasOwn(PAY_METHODS, method) ? EcashPayMethod.of(method as PaymentDecoded['kind']) : null;
	}

	/** The unit an amount is typed in, paying from a unit */
	abstract entryUnit(unit: string): string;

	/** Whether the payer types the amount, paying a reading from a unit */
	abstract typesAmount(option: TOption, unit: string): boolean;

	/** What the mint is asked for in the method's own field: the amount typed, in base units of the entry unit, when the reading takes one */
	abstract ask(option: TOption, unit: string, typed: number | null): number | null;

	/** What a quote was asked for, as an amount to type in base units of the entry unit; null when it named none */
	abstract typed(quote: EcashMeltQuote, unit: string): number | null;

	/** The melt quote arguments carrying an ask */
	public args(ask: number | null): EcashPayAmountArgs {
		return {[this.amount_field]: ask} as EcashPayAmountArgs;
	}

	/** What a quote was asked for, in the method's own field */
	public asked(quote: EcashMeltQuote): number | null {
		return quote[this.amount_field];
	}

	/** What the payee gets, when it's priced in another asset than the one paying */
	public recipientGets(_option: TOption, _quote: EcashMeltQuote, _unit: string): {amount: number; unit: string} | null {
		return null;
	}

	/** The transaction a payment went out in, once the mint names it */
	public transaction(_operation: EcashOperation): string | null {
		return null;
	}

	/** The mint's limits on a typed amount, which hold only while it's typed in the unit paying */
	public limits(mint: EcashMint, option: TOption, unit: string): EcashAmountLimits {
		const method = this.entryUnit(unit) === unit ? mint.getMeltMethod(option.kind, unit) : null;
		return {min: method?.min_amount ?? null, max: method?.max_amount ?? null};
	}
}

/** Invoices: the payee is paid in msat, so an amount is typed in bitcoin, sats from any other unit, and asked in msat */
export class EcashLightningPayMethod<TOption extends PaymentBolt11 | PaymentBolt12 = PaymentBolt11> extends EcashPayMethod<TOption> {
	readonly amount_field = 'amount_msat';

	entryUnit(unit: string): string {
		return getUnitMeta(unit).family === 'btc' ? unit : 'sat';
	}

	/** One that sets no amount */
	typesAmount(option: TOption): boolean {
		return option.amount_msat === null;
	}

	/** The msat typed; none when the reading sets its own */
	ask(option: TOption, unit: string, typed: number | null): number | null {
		return this.typesAmount(option) && typed !== null ? toMsat(this.entryUnit(unit), typed) : null;
	}

	typed(quote: EcashMeltQuote, unit: string): number | null {
		return quote.amount_msat === null ? null : fromMsat(this.entryUnit(unit), quote.amount_msat);
	}

	/** Its amount or price, beside a quote in another asset */
	public override recipientGets(option: TOption, quote: EcashMeltQuote, unit: string): {amount: number; unit: string} | null {
		const price = getEcashRequestPrice(option, quote.amount_msat);
		return price && getUnitMeta(price.unit).asset !== getUnitMeta(unit).asset ? price : null;
	}
}

/** Offers: as invoices, but one priced in a currency is paid as it stands */
export class EcashBolt12PayMethod extends EcashLightningPayMethod<PaymentBolt12> {
	/** One that sets no amount and names no price */
	override typesAmount(option: PaymentBolt12): boolean {
		return super.typesAmount(option) && option.currency === null;
	}
}

/** Addresses: NUT-30 takes the amount in the unit paying, so it's typed there; a link's bitcoin amount fills it from a bitcoin unit */
export class EcashOnchainPayMethod extends EcashPayMethod<PaymentOnchain> {
	readonly amount_field = 'amount';
	override readonly verb = 'Send';
	override readonly titles = {...ECASH_PAY_TITLES, done: 'Sent', open: 'Sending'};
	override readonly fee_label = 'Network fee';
	override readonly confirms = true;

	entryUnit(unit: string): string {
		return unit;
	}

	/** Unless a link sets an amount the unit can carry */
	typesAmount(option: PaymentOnchain, unit: string): boolean {
		return this.linkAmount(option, unit) === null;
	}

	ask(option: PaymentOnchain, unit: string, typed: number | null): number | null {
		return this.linkAmount(option, unit) ?? typed;
	}

	typed(quote: EcashMeltQuote): number | null {
		return quote.amount;
	}

	/** The txid of the outpoint the mint paid to */
	public override transaction(operation: EcashOperation): string | null {
		return operation.payment_proof?.split(':')[0] ?? null;
	}

	/** A link's amount in the unit, when it sets one and the unit is bitcoin */
	private linkAmount(option: PaymentOnchain, unit: string): number | null {
		return option.amount_msat === null ? null : fromMsat(unit, option.amount_msat);
	}
}

/** The payment methods the wallet pays by; kept with the classes so nothing else can create them before they're defined */
const PAY_METHODS: Readonly<Record<PaymentDecoded['kind'], EcashPayMethod>> = {
	bolt11: new EcashLightningPayMethod(),
	bolt12: new EcashBolt12PayMethod(),
	onchain: new EcashOnchainPayMethod(),
};

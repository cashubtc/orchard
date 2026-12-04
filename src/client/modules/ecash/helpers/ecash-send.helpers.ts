/* Application Dependencies */
import {getCashuMethodDisplay} from '@client/modules/cashu/helpers/cashu.helpers';
import {fromMsat, getUnitMeta} from '@client/modules/local/helpers/unit.helpers';
import type {PaymentDecoded, PaymentOption, PaymentRecognized, PaymentRecognizedKind} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import type {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import type {EcashSendPick} from '@client/modules/ecash/types/ecash-send.types';

/** NUT-00 serialized tokens: V3 (cashuA) and V4 (cashuB), in base64 or base64url */
const TOKEN = /^cashu[AB][\w\-+/=]+$/;
/** The token URI scheme, with or without slashes */
const TOKEN_SCHEME = /^cashu:(\/\/)?/i;
const WEB_LINK = /^https?:\/\//i;
/** Wallets link to a token in this query or fragment parameter */
const TOKEN_PARAM = 'token';
/** Formats a send recognizes but can't pay yet */
const RECOGNIZED_LABELS: Record<PaymentRecognizedKind, string> = {
	payment_request: 'Cashu payment requests',
	lnurl: 'LNURL',
	lightning_address: 'Lightning addresses',
	bip353: 'BIP 353 names',
	bolt12_invoice: 'BOLT 12 invoices',
	silent_payment: 'silent payments',
	unsupported_bip321: 'this link',
};
/** Payment methods a mint can pay, named for when the wallet doesn't pay them yet */
const METHOD_LABELS: Record<PaymentDecoded['kind'], string> = {
	bolt11: 'Lightning invoices',
	bolt12: 'Lightning offers',
	onchain: 'Bitcoin addresses',
};

/**
 * The ecash token in a pasted or scanned string, so Pay to can point to Receive.
 * Takes a bare token, a `cashu:` URI, and web links carrying it as a `token` query or fragment parameter.
 * @param {string} input - What was pasted or scanned
 * @returns {string | null} The bare token, or null when there's none
 */
export function findEcashToken(input: string): string | null {
	const text = input.trim();
	const token = WEB_LINK.test(text) ? readTokenParam(text) : text.replace(TOKEN_SCHEME, '');
	return token !== null && TOKEN.test(token) ? token : null;
}

/**
 * The reading a send melts: the best one the mint pays in the unit that hasn't expired, and for an invoice without an amount, one the mint says it pays.
 * When none can be paid, the reason is the best reading's; amounts, limits and networks are left to the mint's quote.
 * @param {PaymentOption[]} options - The readings, best first, as parsePayment gives them
 * @param {EcashMint} mint - The mint sending
 * @param {string} unit - The unit sending in
 * @param {number} now - The current Unix time, in seconds
 * @param {readonly string[]} kinds - The methods the wallet pays by, every one unless narrowed
 * @returns {EcashSendPick} The reading to quote, or why there's none
 */
export function pickEcashSendOption(
	options: PaymentOption[],
	mint: EcashMint,
	unit: string,
	now: number,
	kinds: readonly string[] = Object.keys(METHOD_LABELS),
): EcashSendPick {
	const picks = options.map((option) => pickOne(option, mint, unit, now, kinds));
	return picks.find((pick) => pick.option !== null) ?? picks[0] ?? {option: null, reason: 'Not an invoice, offer or address'};
}

/**
 * What a payment request pays its payee: its price in a currency, or its amount in bitcoin, the one asked for when it sets none
 * @param {PaymentDecoded} option - The reading being paid
 * @param {number | null} amount_msat - The msat asked for a request that sets no amount
 * @returns {{amount: number; unit: string} | null} The amount and the unit to show it in; null when there's none, or the currency is one Orchard can't show
 */
export function getEcashRequestPrice(option: PaymentDecoded, amount_msat: number | null = null): {amount: number; unit: string} | null {
	if (option.kind === 'bolt12' && option.currency) {
		const unit = option.currency.code.toLowerCase();
		return getUnitMeta(unit).family === 'fiat' ? {amount: option.currency.amount, unit} : null;
	}
	const msat = option.amount_msat ?? amount_msat;
	return msat === null ? null : getEcashRequestAmount(msat);
}

/**
 * Whether a payment request leaves its amount to the payer: no bitcoin amount, and no price in a currency
 * @param {PaymentDecoded} option - The reading being paid
 * @returns {boolean} True when the payer names the amount
 */
export function isEcashRequestAmountless(option: PaymentDecoded): boolean {
	return option.amount_msat === null && !(option.kind === 'bolt12' && option.currency !== null);
}

/**
 * The unit a Lightning amount is typed in: the paying unit when it's a bitcoin one, otherwise sats, since the payee is paid in msat
 * @param {string} unit - The unit paying
 * @returns {string} The unit to type the amount in
 */
export function getEcashLightningUnit(unit: string): string {
	return getUnitMeta(unit).family === 'btc' ? unit : 'sat';
}

/** An msat amount as it reads: whole sats, or msat when it carries a fraction of one */
function getEcashRequestAmount(amount_msat: number): {amount: number; unit: string} {
	const sats = fromMsat('sat', amount_msat);
	return sats !== null && Number.isInteger(sats) ? {amount: sats, unit: 'sat'} : {amount: amount_msat, unit: 'msat'};
}

/** The `token` parameter of a web link, from its query or its fragment */
function readTokenParam(text: string): string | null {
	try {
		const url = new URL(text);
		return url.searchParams.get(TOKEN_PARAM) ?? new URLSearchParams(url.hash.slice(1)).get(TOKEN_PARAM);
	} catch {
		return null;
	}
}

/** One reading as a pick, or why it can't be paid */
function pickOne(option: PaymentOption, mint: EcashMint, unit: string, now: number, kinds: readonly string[]): EcashSendPick {
	if (isRecognized(option)) return {option: null, reason: `Can't pay ${RECOGNIZED_LABELS[option.kind]} yet`};
	if (!kinds.includes(option.kind)) return {option: null, reason: `Can't pay ${METHOD_LABELS[option.kind]} yet`};
	const reason = getMeltBlock(option, mint, unit, now);
	return reason === null ? {option, reason: null} : {option: null, reason};
}

/** Whether a reading was only recognized, so no mint can quote it yet */
function isRecognized(option: PaymentOption): option is PaymentRecognized {
	return option.kind in RECOGNIZED_LABELS;
}

/** Why the mint can't pay a reading in the unit; null when it can */
function getMeltBlock(option: PaymentDecoded, mint: EcashMint, unit: string, now: number): string | null {
	if (mint.melt_blocked) return mint.melt_blocked;
	const method = mint.getMeltMethod(option.kind, unit);
	if (!method) return `This mint can't pay ${getCashuMethodDisplay(option.kind).label} in ${getUnitMeta(unit).code.toUpperCase()}`;
	if (option.kind === 'bolt11' && option.amount_msat === null && !method.options?.amountless) {
		return "This mint can't pay invoices without an amount";
	}
	if (option.kind === 'onchain' || option.expires_at === null || option.expires_at > now) return null;
	return `This ${option.kind === 'bolt11' ? 'invoice' : 'offer'} expired`;
}

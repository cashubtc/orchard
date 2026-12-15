/* Application Dependencies */
import {getCashuMethodDisplay} from '@client/modules/cashu/helpers/cashu.helpers';
import {fromMsat, getUnitMeta} from '@client/modules/local/helpers/unit.helpers';
import type {PaymentDecoded, PaymentOption, PaymentRecognized, PaymentRecognizedKind} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import type {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import type {EcashMeltQuoteFee} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import type {
	EcashPaySpeed,
	EcashSendPick,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet-send.types';

/** NUT-00 serialized tokens: V3 (cashuA) and V4 (cashuB), in base64 or base64url */
const TOKEN = /^cashu[AB][\w\-+/=]+$/;
/** Bitcoin's target time between blocks */
const BLOCK_MINUTES = 10;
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
/** Payment methods a mint can pay, named for when none of the wallet's mints pays one */
const METHOD_LABELS: Record<PaymentDecoded['kind'], string> = {
	bolt11: 'Lightning invoices',
	bolt12: 'Lightning offers',
	onchain: 'Bitcoin addresses',
};
/** One of each payment method, named for when a reading isn't the method picked */
const METHOD_NAMES: Record<PaymentDecoded['kind'], string> = {
	bolt11: 'Lightning invoice',
	bolt12: 'Lightning offer',
	onchain: 'Bitcoin address',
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
 * @param {string | null} picked - The method the payer picked, or null when it's detected
 * @returns {EcashSendPick} The reading to quote, or why there's none
 */
export function pickEcashSendOption(
	options: PaymentOption[],
	mint: EcashMint,
	unit: string,
	now: number,
	kinds: readonly string[] = Object.keys(METHOD_LABELS),
	picked: string | null = null,
): EcashSendPick {
	const picks = options.map((option) => pickOne(option, mint, unit, now, kinds, picked));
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
 * The ways to pay a melt quote as speeds, fastest first, each named and timed for the list
 * @param {EcashMeltQuoteFee[]} fees - The quote's ways to pay
 * @returns {EcashPaySpeed[]} Fast first, Slow last, Normal between; one with no block estimate last and untimed
 */
export function getEcashPaySpeeds(fees: EcashMeltQuoteFee[]): EcashPaySpeed[] {
	const blocks = (fee: EcashMeltQuoteFee): number => fee.estimated_blocks ?? Number.MAX_SAFE_INTEGER;
	const sorted = [...fees].sort((a, b) => blocks(a) - blocks(b));
	return sorted.map((fee, index) => ({
		fee,
		name: getSpeedName(index, sorted.length),
		time: fee.estimated_blocks === null ? null : getSpeedTime(fee.estimated_blocks),
	}));
}

/**
 * The speed a payment starts on: the middle one, or the faster of two, unless the balance only covers a slower one
 * @param {EcashPaySpeed[]} speeds - The speeds, fastest first
 * @returns {EcashPaySpeed} The middle speed when the balance covers it, else the fastest it covers, else the middle one
 */
export function pickEcashPaySpeed(speeds: EcashPaySpeed[]): EcashPaySpeed {
	const middle = speeds[Math.floor((speeds.length - 1) / 2)];
	return middle.fee.sufficient ? middle : (speeds.find((speed) => speed.fee.sufficient) ?? middle);
}

/**
 * A count of something, its noun plural unless there's one
 * @param {number} count - How many
 * @param {string} noun - The thing counted, singular
 * @returns {string} The count and noun, e.g. "2 confirmations"
 */
export function getEcashCountText(count: number, noun: string): string {
	return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** How long confirming in about this many blocks takes, at ten minutes a block, in the largest whole unit it reaches */
function getSpeedTime(blocks: number): string {
	const minutes = Math.max(1, blocks) * BLOCK_MINUTES;
	if (minutes < 60) return `About ${getEcashCountText(minutes, 'minute')}`;
	if (minutes < 60 * 24) return `About ${getEcashCountText(Math.round(minutes / 60), 'hour')}`;
	return `About ${getEcashCountText(Math.round(minutes / (60 * 24)), 'day')}`;
}

/** A speed's name by its place in a list fastest first: Fast first, Slow last, Normal between */
function getSpeedName(index: number, count: number): string {
	if (index === 0) return 'Fast';
	return index === count - 1 ? 'Slow' : 'Normal';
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
function pickOne(
	option: PaymentOption,
	mint: EcashMint,
	unit: string,
	now: number,
	kinds: readonly string[],
	picked: string | null,
): EcashSendPick {
	if (isRecognized(option)) return {option: null, reason: `Can't pay ${RECOGNIZED_LABELS[option.kind]} yet`};
	if (!kinds.includes(option.kind)) return {option: null, reason: getUnpaidKindReason(option, picked)};
	const reason = getMeltBlock(option, mint, unit, now);
	return reason === null ? {option, reason: null} : {option: null, reason};
}

/** Why a reading by a method the panel doesn't pay by can't be paid: it isn't the method picked, or none of the wallet's mints pays it */
function getUnpaidKindReason(option: PaymentDecoded, picked: string | null): string {
	if (picked !== null && Object.hasOwn(METHOD_NAMES, picked)) return `Not a ${METHOD_NAMES[picked as PaymentDecoded['kind']]}`;
	return `None of your mints pay ${METHOD_LABELS[option.kind]}`;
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

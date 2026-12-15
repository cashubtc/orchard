/* Application Dependencies */
import type {PaymentBolt11, PaymentBolt12, PaymentOnchain} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMeltQuoteFee} from '@client/modules/ecash/classes/ecash-melt-quote.class';
/* Shared Dependencies */
import type {OrchardNut5Method} from '@shared/generated.types';
/* Local Dependencies */
import {
	findEcashToken,
	getEcashCountText,
	getEcashPaySpeeds,
	getEcashRequestPrice,
	pickEcashPaySpeed,
	pickEcashSendOption,
} from './ecash-subsection-wallet-send.helpers';

const NOW = 1800000000;
const TOKEN = 'cashuBo2F0gqJhaUgA_9SLj17PgGFwgaNhYQFhc3hAYWNjMTI0MzVlN2I4NDg0YzNjZjE4NTAxNDkyMThhZjkwZjcxNmE1MmJmNGE1ZWQzNDdl';
const INVOICE: PaymentBolt11 = {
	kind: 'bolt11',
	request: 'lnbc10n1invoice',
	amount_msat: 1000,
	description: null,
	created_at: NOW - 60,
	expires_at: NOW + 3600,
	networks: ['mainnet'],
};
const OFFER: PaymentBolt12 = {
	kind: 'bolt12',
	request: 'lno1offer',
	amount_msat: null,
	currency: null,
	description: null,
	issuer: null,
	expires_at: null,
	networks: ['mainnet'],
};
const ADDRESS: PaymentOnchain = {kind: 'onchain', request: 'bc1qaddress', amount_msat: null, description: null, networks: ['mainnet']};

/** A mint that melts by these NUT-05 methods */
function mintWith(methods: OrchardNut5Method[]): EcashMint {
	return new EcashMint({
		id: 'mint-1',
		urls: [],
		is_orchard: false,
		created_at: 0,
		info: {nuts: {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods}}},
	});
}

/** A mint that melts with each method in sat, saying it pays invoices without an amount */
function mintMelting(...methods: string[]): EcashMint {
	return mintWith(methods.map((method) => ({method, unit: 'sat', options: {amountless: method === 'bolt11'}})));
}

describe('EcashSubsectionWalletSendHelpers', () => {
	describe('findEcashToken', () => {
		it('finds a bare token, V3 or V4', () => {
			expect(findEcashToken(TOKEN)).toBe(TOKEN);
			expect(findEcashToken('cashuAeyJ0b2tlbiI6W119')).toBe('cashuAeyJ0b2tlbiI6W119');
		});

		it('takes a cashu: URI in any case, with or without slashes, trimming what was pasted', () => {
			expect(findEcashToken(`  CASHU:${TOKEN}\n`)).toBe(TOKEN);
			expect(findEcashToken(`cashu://${TOKEN}`)).toBe(TOKEN);
		});

		it('follows the token parameter of a web link, in its query or its fragment', () => {
			expect(findEcashToken(`https://wallet.example.com/?token=${TOKEN}`)).toBe(TOKEN);
			expect(findEcashToken(`https://wallet.example.com/#token=${TOKEN}`)).toBe(TOKEN);
			expect(findEcashToken('https://wallet.example.com/receive')).toBeNull();
		});

		it('finds nothing in what is not a token', () => {
			expect(findEcashToken('lnbc10n1invoice')).toBeNull();
			expect(findEcashToken('cashuC')).toBeNull();
			expect(findEcashToken('')).toBeNull();
		});
	});

	describe('pickEcashSendOption', () => {
		it('picks the best reading the mint pays in the unit', () => {
			expect(pickEcashSendOption([OFFER, INVOICE, ADDRESS], mintMelting('bolt11', 'onchain'), 'sat', NOW)).toEqual({
				option: INVOICE,
				reason: null,
			});
		});

		it('passes over an expired invoice to the address carried with it', () => {
			const expired = {...INVOICE, expires_at: NOW};
			expect(pickEcashSendOption([expired, ADDRESS], mintMelting('bolt11', 'onchain'), 'sat', NOW).option).toBe(ADDRESS);
		});

		it("gives the best reading's reason when none can be paid", () => {
			const mint = mintMelting('bolt11');
			expect(pickEcashSendOption([], mint, 'sat', NOW).reason).toBe('Not an invoice, offer or address');
			expect(pickEcashSendOption([{kind: 'lnurl', request: 'lnurl1'}], mint, 'sat', NOW).reason).toBe("Can't pay LNURL yet");
			expect(pickEcashSendOption([OFFER, INVOICE], mint, 'usd', NOW).reason).toBe("This mint can't pay BOLT 12 in USD");
			expect(pickEcashSendOption([{...INVOICE, expires_at: NOW - 1}], mint, 'sat', NOW).reason).toBe('This invoice expired');
			expect(pickEcashSendOption([{...OFFER, expires_at: NOW}], mintMelting('bolt12'), 'sat', NOW).reason).toBe('This offer expired');
		});

		it('passes over readings by methods the panel does not pay by, saying none of the mints pays them when nothing else is payable', () => {
			const mint = mintMelting('bolt11', 'bolt12', 'onchain');
			expect(pickEcashSendOption([OFFER, INVOICE], mint, 'sat', NOW, ['bolt11']).option).toBe(INVOICE);
			expect(pickEcashSendOption([OFFER], mint, 'sat', NOW, ['bolt11']).reason).toBe('None of your mints pay Lightning offers');
			expect(pickEcashSendOption([ADDRESS], mint, 'sat', NOW, ['bolt11']).reason).toBe('None of your mints pay Bitcoin addresses');
		});

		it('says what was pasted isn’t the method picked', () => {
			const mint = mintMelting('bolt11', 'bolt12', 'onchain');
			expect(pickEcashSendOption([INVOICE], mint, 'sat', NOW, ['onchain'], 'onchain').reason).toBe('Not a Bitcoin address');
			expect(pickEcashSendOption([ADDRESS], mint, 'sat', NOW, ['bolt12'], 'bolt12').reason).toBe('Not a Lightning offer');
		});

		it("waits for the mint's info before judging", () => {
			const mint = new EcashMint({id: 'mint-1', urls: [], is_orchard: false, created_at: 0, info: null});
			expect(pickEcashSendOption([INVOICE], mint, 'sat', NOW).reason).toBe("Waiting for this mint's info");
		});

		it('pays an invoice without an amount only at a mint whose NUT-05 options say it can', () => {
			const amountless = {...INVOICE, amount_msat: null};
			expect(pickEcashSendOption([amountless], mintMelting('bolt11'), 'sat', NOW).option).toBe(amountless);
			const off_spec = mintWith([{method: 'bolt11', unit: 'sat', amountless: true}]);
			expect(pickEcashSendOption([amountless], off_spec, 'sat', NOW).reason).toBe("This mint can't pay invoices without an amount");
		});
	});

	describe('getEcashRequestPrice', () => {
		it('reads what the payee gets: the amount set, or the one asked when none is', () => {
			expect(getEcashRequestPrice(INVOICE)).toEqual({amount: 1, unit: 'sat'});
			expect(getEcashRequestPrice(OFFER)).toBeNull();
			expect(getEcashRequestPrice(OFFER, 2_100_000)).toEqual({amount: 2100, unit: 'sat'});
		});

		it('reads whole sats as sat, and keeps msat when there is a fraction of one', () => {
			expect(getEcashRequestPrice(OFFER, 21_333)).toEqual({amount: 21_333, unit: 'msat'});
		});

		it('reads a price in a currency the unit registry knows, and none in one it doesn’t', () => {
			expect(getEcashRequestPrice({...OFFER, currency: {code: 'EUR', amount: 500}})).toEqual({amount: 500, unit: 'eur'});
			expect(getEcashRequestPrice({...OFFER, currency: {code: 'CHF', amount: 500}})).toBeNull();
		});
	});

	describe('speeds', () => {
		const fee = (estimated_blocks: number | null, sufficient = true): EcashMeltQuoteFee =>
			new EcashMeltQuoteFee({fee_index: estimated_blocks, estimated_blocks, fee: 1, total: 1, sufficient});

		it('lists the ways to pay fastest first, named Fast, Normal and Slow, one with no estimate last and untimed', () => {
			const speeds = getEcashPaySpeeds([fee(6), fee(null), fee(1), fee(3)]);
			expect(speeds.map(({name, time}) => [name, time])).toEqual([
				['Fast', 'About 10 minutes'],
				['Normal', 'About 30 minutes'],
				['Normal', 'About 1 hour'],
				['Slow', null],
			]);
			expect(getEcashPaySpeeds([fee(1), fee(144)]).map(({name}) => name)).toEqual(['Fast', 'Slow']);
		});

		it('says roughly how long a block estimate takes, in the largest whole unit it reaches', () => {
			expect(getEcashPaySpeeds([fee(18), fee(288)]).map(({time}) => time)).toEqual(['About 3 hours', 'About 2 days']);
		});

		it('starts on the middle speed, or the faster of two, unless the balance only covers a slower one', () => {
			const three = getEcashPaySpeeds([fee(1), fee(3), fee(6)]);
			const two = getEcashPaySpeeds([fee(1), fee(6)]);
			const short = getEcashPaySpeeds([fee(1, false), fee(3, false), fee(6)]);
			expect([pickEcashPaySpeed(three), pickEcashPaySpeed(two), pickEcashPaySpeed(short)].map(({name}) => name)).toEqual([
				'Normal',
				'Fast',
				'Slow',
			]);
		});
	});

	describe('getEcashCountText', () => {
		it('makes the noun plural unless there is one', () => {
			expect([0, 1, 2].map((count) => getEcashCountText(count, 'confirmation'))).toEqual([
				'0 confirmations',
				'1 confirmation',
				'2 confirmations',
			]);
		});
	});
});

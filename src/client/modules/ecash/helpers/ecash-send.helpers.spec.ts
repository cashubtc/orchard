/* Application Dependencies */
import type {PaymentBolt11, PaymentBolt12, PaymentOnchain} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
/* Local Dependencies */
import {findEcashToken, getEcashRequestAmount, pickEcashSendOption} from './ecash-send.helpers';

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

/** A mint that melts with each method in sat */
function mintMelting(...methods: string[]): EcashMint {
	const nut5 = {disabled: false, methods: methods.map((method) => ({method, unit: 'sat'}))};
	return new EcashMint({
		id: 'mint-1',
		urls: [],
		is_orchard: false,
		created_at: 0,
		info: {nuts: {nut4: {disabled: false, methods: []}, nut5}},
	});
}

describe('EcashSendHelpers', () => {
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

		it('passes over readings by methods the wallet does not pay by yet, naming them when nothing else is payable', () => {
			const mint = mintMelting('bolt11', 'bolt12', 'onchain');
			expect(pickEcashSendOption([OFFER, INVOICE], mint, 'sat', NOW, ['bolt11']).option).toBe(INVOICE);
			expect(pickEcashSendOption([OFFER], mint, 'sat', NOW, ['bolt11']).reason).toBe("Can't pay Lightning offers yet");
			expect(pickEcashSendOption([ADDRESS], mint, 'sat', NOW, ['bolt11']).reason).toBe("Can't pay Bitcoin addresses yet");
		});

		it("waits for the mint's info before judging", () => {
			const mint = new EcashMint({id: 'mint-1', urls: [], is_orchard: false, created_at: 0, info: null});
			expect(pickEcashSendOption([INVOICE], mint, 'sat', NOW).reason).toBe("Waiting for this mint's info");
		});
	});

	describe('getEcashRequestAmount', () => {
		it('reads whole sats as sat, and keeps msat when there is a fraction of one', () => {
			expect(getEcashRequestAmount(2_100_000)).toEqual({amount: 2100, unit: 'sat'});
			expect(getEcashRequestAmount(21_333)).toEqual({amount: 21_333, unit: 'msat'});
		});
	});
});

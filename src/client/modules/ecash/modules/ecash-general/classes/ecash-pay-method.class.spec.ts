/* Application Dependencies */
import type {PaymentBolt11, PaymentBolt12, PaymentOnchain} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashBolt12PayMethod, EcashLightningPayMethod, EcashOnchainPayMethod, EcashPayMethod} from './ecash-pay-method.class';

const INVOICE: PaymentBolt11 = {
	kind: 'bolt11',
	request: 'lnbc21u1invoice',
	amount_msat: 2_100_000,
	description: null,
	created_at: 0,
	expires_at: 4_000_000_000,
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
const LINK: PaymentOnchain = {...ADDRESS, amount_msat: 10_000_000};

const mint = new EcashMint({
	id: 'cedar',
	urls: [],
	is_orchard: false,
	created_at: 0,
	info: {
		nuts: {
			nut4: {disabled: false, methods: []},
			nut5: {
				disabled: false,
				methods: [
					{method: 'bolt12', unit: 'sat', min_amount: 1, max_amount: 500_000},
					{method: 'bolt12', unit: 'usd', min_amount: 1, max_amount: 50_000},
					{method: 'onchain', unit: 'usd', min_amount: 500, max_amount: 100_000},
				],
			},
		},
	},
});
const quoteOf = (amount: number, amount_msat: number | null): EcashMeltQuote =>
	new EcashMeltQuote({quote_id: 'melt-1', amount, amount_msat, expiry: null, balance: 0, fees: []});

describe('EcashPayMethod', () => {
	const lightning = EcashPayMethod.of('bolt12');
	const onchain = EcashPayMethod.of('onchain');

	it('finds the rules for each method the wallet pays by, in list order, and none for others', () => {
		expect(EcashPayMethod.kinds).toEqual(['bolt11', 'bolt12', 'onchain']);
		expect(EcashPayMethod.of('bolt11')).toBeInstanceOf(EcashLightningPayMethod);
		expect(lightning).toBeInstanceOf(EcashBolt12PayMethod);
		expect(onchain).toBeInstanceOf(EcashOnchainPayMethod);
		expect(EcashPayMethod.find('onchain')).toBe(onchain);
		expect([EcashPayMethod.find('custom'), EcashPayMethod.find('constructor'), EcashPayMethod.find(null)]).toEqual([null, null, null]);
	});

	describe('Lightning', () => {
		it('types an amount in bitcoin, sats from any other unit, and asks for it in msat', () => {
			expect(['sat', 'msat', 'usd'].map((unit) => lightning.entryUnit(unit))).toEqual(['sat', 'msat', 'sat']);
			expect(lightning.ask(OFFER, 'usd', 1000)).toBe(1_000_000);
			expect(lightning.args(1_000_000)).toEqual({amount_msat: 1_000_000});
		});

		it('takes no amount for a request that sets one or names a price', () => {
			const priced: PaymentBolt12 = {...OFFER, currency: {code: 'EUR', amount: 500}};
			expect([OFFER, INVOICE, priced].map((option) => lightning.typesAmount(option, 'sat'))).toEqual([true, false, false]);
			expect(lightning.ask(INVOICE, 'sat', 1000)).toBeNull();
		});

		it('reads what a quote asked, as msat and as an amount to type', () => {
			const quote = quoteOf(110, 1_000_000);
			expect(lightning.asked(quote)).toBe(1_000_000);
			expect(lightning.typed(quote, 'usd')).toBe(1000);
			expect(lightning.typed(quoteOf(1000, null), 'sat')).toBeNull();
		});

		it('holds a typed amount to the mint’s limits only while it’s typed in the unit paying', () => {
			expect(lightning.limits(mint, OFFER, 'sat')).toEqual({min: 1, max: 500_000});
			expect(lightning.limits(mint, OFFER, 'usd')).toEqual({min: null, max: null});
		});

		it('says what the recipient gets beside a quote in another asset', () => {
			expect(lightning.recipientGets(OFFER, quoteOf(110, 1_000_000), 'usd')).toEqual({amount: 1000, unit: 'sat'});
			expect(lightning.recipientGets(OFFER, quoteOf(1000, 1_000_000), 'sat')).toBeNull();
		});

		it('pays, and reads as paid', () => {
			expect([lightning.verb, lightning.titles.done, lightning.fee_label, lightning.confirms]).toEqual(['Pay', 'Paid', 'Fee', false]);
		});
	});

	describe('onchain', () => {
		it('types an amount in the unit paying and asks for it there', () => {
			expect(onchain.entryUnit('usd')).toBe('usd');
			expect(onchain.typesAmount(ADDRESS, 'usd')).toBeTrue();
			expect(onchain.ask(ADDRESS, 'usd', 1100)).toBe(1100);
			expect(onchain.args(1100)).toEqual({amount: 1100});
		});

		it('takes a link’s amount from a bitcoin unit, and has dollars typed from any other', () => {
			expect(onchain.typesAmount(LINK, 'sat')).toBeFalse();
			expect(onchain.ask(LINK, 'sat', null)).toBe(10_000);
			expect(onchain.typesAmount(LINK, 'usd')).toBeTrue();
			expect(onchain.ask(LINK, 'usd', 1100)).toBe(1100);
		});

		it('reads what a quote asked in the unit, and always holds the mint’s limits', () => {
			const quote = quoteOf(1100, null);
			expect([onchain.asked(quote), onchain.typed(quote, 'usd')]).toEqual([1100, 1100]);
			expect(onchain.limits(mint, ADDRESS, 'usd')).toEqual({min: 500, max: 100_000});
		});

		it('never says what the recipient gets, since the sats sent from another unit aren’t known', () => {
			expect(onchain.recipientGets(LINK, quoteOf(1100, null), 'usd')).toBeNull();
		});

		it('reads the transaction from the outpoint the mint paid to, where Lightning has none', () => {
			const paid = (payment_proof: string | null): EcashOperation =>
				new EcashOperation({
					id: 'op-1',
					mint_id: 'cedar',
					type: WalletOperationType.Melt,
					state: WalletOperationState.Finalized,
					unit: 'sat',
					amount: 10_000,
					payment_proof,
					created_at: 0,
					updated_at: 0,
				});
			expect(onchain.transaction(paid('a1b2:1'))).toBe('a1b2');
			expect(onchain.transaction(paid(null))).toBeNull();
			expect(lightning.transaction(paid('preimage'))).toBeNull();
		});

		it('sends, reads as sent, and waits on blocks while pending', () => {
			expect([onchain.verb, onchain.titles.done, onchain.titles.open, onchain.fee_label, onchain.confirms]).toEqual([
				'Send',
				'Sent',
				'Sending',
				'Network fee',
				true,
			]);
		});
	});
});

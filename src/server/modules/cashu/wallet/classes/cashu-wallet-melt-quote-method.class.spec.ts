/* Core Dependencies */
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import {Amount, type MeltQuoteBolt11Response, type MeltQuoteOnchainResponse, type MintInfo, type Wallet} from '@cashu/cashu-ts';
/* Local Dependencies */
import {
	CashuWalletBolt11MeltQuoteMethod,
	CashuWalletBolt12MeltQuoteMethod,
	CashuWalletMeltQuoteMethod,
	CashuWalletOnchainMeltQuoteMethod,
} from './cashu-wallet-melt-quote-method.class.js';

describe('CashuWalletMeltQuoteMethod', () => {
	const bolt11 = new CashuWalletBolt11MeltQuoteMethod();
	const bolt12 = new CashuWalletBolt12MeltQuoteMethod();
	const onchain = new CashuWalletOnchainMeltQuoteMethod();
	const lightning = {
		quote: 'melt-1',
		amount: Amount.from(25),
		expiry: 0,
		fee_reserve: Amount.from(2),
		payment_preimage: 'ff',
	} as MeltQuoteBolt11Response;
	const address = {
		quote: 'melt-2',
		amount: Amount.from(50),
		expiry: 1_000,
		fee_options: [
			{fee_index: 0, fee_reserve: Amount.from(6), estimated_blocks: 1},
			{fee_index: 1, fee_reserve: Amount.from(2), estimated_blocks: 144},
			{fee_index: 2, fee_reserve: Amount.from(1), estimated_blocks: 1.5},
		],
		outpoint: 'txid:0',
	} as unknown as MeltQuoteOnchainResponse;
	const walletIn = (unit: string, quoted = lightning) =>
		({
			unit,
			createMeltQuoteBolt11: jest.fn(async () => quoted),
			createMeltQuoteBolt12: jest.fn(async () => quoted),
			createMeltQuoteOnchain: jest.fn(async () => address),
			checkMeltQuoteBolt11: jest.fn(async () => lightning),
			checkMeltQuote: jest.fn(async () => address),
		}) as unknown as Wallet;

	it('finds the rules for a method the wallet pays by, and none for an unknown or inherited name', () => {
		expect(CashuWalletMeltQuoteMethod.find('onchain')).toBeInstanceOf(CashuWalletOnchainMeltQuoteMethod);
		expect([CashuWalletMeltQuoteMethod.find('custom'), CashuWalletMeltQuoteMethod.find('constructor')]).toEqual([null, null]);
	});

	it('takes Lightning amounts in msat and onchain amounts in the unit', () => {
		expect([bolt11, bolt12, onchain].map((method) => method.amount_field)).toEqual(['amount_msat', 'amount_msat', 'amount']);
	});

	it('quotes a Lightning request with its one reserve, sending an amount only when given one and saying what it asked', async () => {
		const wallet = walletIn('sat');
		expect(await bolt11.quote(wallet, 'lnbc100n1fake', null)).toEqual({
			quote_id: 'melt-1',
			amount: 25,
			amount_msat: null,
			expiry: null,
			reserves: [{fee_index: null, estimated_blocks: null, fee_reserve: 2}],
		});
		expect((await bolt11.quote(wallet, 'lnbc1fake', 25_000)).amount_msat).toBe(25_000);
		expect(wallet.createMeltQuoteBolt11).toHaveBeenNthCalledWith(1, 'lnbc100n1fake', undefined);
		expect(wallet.createMeltQuoteBolt11).toHaveBeenNthCalledWith(2, 'lnbc1fake', 25_000);
	});

	it('sends a Lightning amount in msat whatever the unit paying it', async () => {
		const wallet = walletIn('usd');
		await bolt12.quote(wallet, 'lno1fake', 25_000);
		expect(wallet.createMeltQuoteBolt12).toHaveBeenCalledWith('lno1fake', 25_000);
	});

	it('refuses a Lightning amount that is not a whole msat', async () => {
		const wallet = walletIn('sat');
		await expect(bolt11.quote(wallet, 'lnbc1fake', 2.5)).rejects.toThrow('Invalid number amount: 2.5');
		expect(wallet.createMeltQuoteBolt11).not.toHaveBeenCalled();
	});

	it('starts Max at the budget, in whole sats for Lightning from a bitcoin unit, without asking the mint', async () => {
		const [sat, msat, btc] = [walletIn('sat'), walletIn('msat'), walletIn('btc')];
		expect(await bolt12.maxStart(sat, 'lno1fake', 98)).toBe(98_000);
		expect(await bolt12.maxStart(msat, 'lno1fake', 98_500)).toBe(98_000);
		expect(await bolt12.maxStart(btc, 'lno1fake', 98)).toBe(98_000);
		expect(await onchain.maxStart(sat, 'bcrt1qfake', 50)).toBe(50);
		expect(sat.createMeltQuoteBolt12).not.toHaveBeenCalled();
		expect(msat.createMeltQuoteBolt12).not.toHaveBeenCalled();
		expect(btc.createMeltQuoteBolt12).not.toHaveBeenCalled();
		expect(sat.createMeltQuoteOnchain).not.toHaveBeenCalled();
	});

	it('starts Lightning Max from another unit at what the mint asks for 10,000 sats, its fee reserve included', async () => {
		const wallet = walletIn('usd', {...lightning, amount: Amount.from(950)});
		expect(await bolt12.maxStart(wallet, 'lno1fake', 2300)).toBe(24_159_000);
		expect(wallet.createMeltQuoteBolt12).toHaveBeenCalledWith('lno1fake', 10_000_000);
	});

	it('shrinks the next Max ask by the share of its quote that fits, Lightning in whole sats', () => {
		expect(bolt12.scaleAmount(100_000, 98, 100)).toBe(98_000);
		expect(bolt12.scaleAmount(24_210_000, 2290, 2301)).toBe(24_094_000);
		expect(onchain.scaleAmount(100, 94, 100)).toBe(94);
	});

	it('quotes an address for an amount with a reserve per speed, showing a malformed block estimate as unknown', async () => {
		const wallet = walletIn('sat');
		expect(await onchain.quote(wallet, 'bcrt1qfake', 50)).toEqual({
			quote_id: 'melt-2',
			amount: 50,
			amount_msat: null,
			expiry: 1_000,
			reserves: [
				{fee_index: 0, estimated_blocks: 1, fee_reserve: 6},
				{fee_index: 1, estimated_blocks: 144, fee_reserve: 2},
				{fee_index: 2, estimated_blocks: null, fee_reserve: 1},
			],
		});
		expect(wallet.createMeltQuoteOnchain).toHaveBeenCalledWith('bcrt1qfake', 50);
	});

	it("checks a quote again by id, a bolt11 invoice through cashu-ts's own call that checks its amount", async () => {
		const wallet = walletIn('sat');
		expect(await bolt11.check(wallet, 'melt-1')).toBe(lightning);
		expect(await onchain.check(wallet, 'melt-2')).toBe(address);
		expect(wallet.checkMeltQuoteBolt11).toHaveBeenCalledWith('melt-1');
		expect(wallet.checkMeltQuote).toHaveBeenCalledWith('onchain', 'melt-2');
	});

	it('picks the reserve for the way chosen to pay: the one Lightning has, or the onchain speed', () => {
		expect(bolt11.reserve(lightning, null)).toBe(2);
		expect(onchain.reserve(address, 1)).toBe(2);
	});

	it('proves payment with the preimage, or the outpoint for onchain', () => {
		expect([bolt11.paymentProof(lightning), onchain.paymentProof(address)]).toEqual(['ff', 'txid:0']);
	});

	it('asks the mint not to hold the melt open on the payment, sending the onchain speed with it', () => {
		expect(bolt11.meltOptions(null)).toEqual({preferAsync: true});
		expect(onchain.meltOptions(2)).toEqual({preferAsync: true, extraPayload: {fee_index: 2}});
	});

	it('watches bolt11 melts on their melt quote subscription, and polls bolt12 and onchain ones', () => {
		expect([bolt11, bolt12, onchain].map((method) => method.socket_kind)).toEqual(['bolt11_melt_quote', null, null]);
	});

	it('follows only onchain payments on the chain', () => {
		expect([bolt11, bolt12, onchain].map((method) => method.tracks_chain)).toEqual([false, false, true]);
	});

	it("caps one payment at the method's NUT-05 max_amount", () => {
		const info = {isSupported: jest.fn(() => ({params: [{method: 'onchain', unit: 'sat', max_amount: 600}]}))} as unknown as MintInfo;
		expect(onchain.maxAmount(info, 'sat')).toBe(600);
		expect(info.isSupported).toHaveBeenCalledWith(5);
	});
});

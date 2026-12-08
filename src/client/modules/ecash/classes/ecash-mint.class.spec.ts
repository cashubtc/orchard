/* Shared Dependencies */
import {OrchardNut4, OrchardNut5} from '@shared/generated.types';
/* Local Dependencies */
import {EcashMint} from './ecash-mint.class';

describe('EcashMint', () => {
	const withNut4 = (nut4: OrchardNut4 | null, nut5: OrchardNut5 = {disabled: false, methods: []}) =>
		new EcashMint({
			id: 'mint-1',
			urls: ['https://mint.orchard.example:3338'],
			is_orchard: true,
			created_at: 0,
			info: nut4 ? {nuts: {nut4, nut5}} : null,
		});
	const NO_NUT4: OrchardNut4 = {disabled: false, methods: []};

	it('falls back to its host while it has no info', () => {
		const mint = withNut4(null);
		expect(mint.display_name).toBe('mint.orchard.example:3338');
		expect(mint.icon_url).toBeNull();
	});

	it('falls back to its host when its info names it nothing', () => {
		const mint = new EcashMint({
			id: 'mint-1',
			urls: ['https://mint.orchard.example:3338'],
			is_orchard: false,
			created_at: 0,
			info: {name: '', nuts: {nut4: NO_NUT4, nut5: {disabled: false, methods: []}}},
		});
		expect(mint.display_name).toBe('mint.orchard.example:3338');
	});

	it('issues over bolt11 only, in each unit once, carrying the limits', () => {
		const mint = withNut4({
			disabled: false,
			methods: [
				{method: 'bolt11', unit: 'sat', min_amount: 1, max_amount: 500000},
				{method: 'bolt12', unit: 'sat'},
				{method: 'bolt12', unit: 'eur'},
				{method: 'bolt11', unit: 'usd'},
			],
		});
		expect(mint.units).toEqual(['sat', 'eur', 'usd']);
		expect(mint.issue_units).toEqual(['sat', 'usd']);
		expect(mint.getIssueMethod('sat')).toEqual(jasmine.objectContaining({min_amount: 1, max_amount: 500000}));
		expect(mint.getIssueMethod('eur')).toBeNull();
		expect(mint.issue_blocked).toBeNull();
	});

	it('receives by each NUT-04 method in its units, bitcoin first, and by none while minting is disabled', () => {
		const methods = [
			{method: 'bolt11', unit: 'usd', options: {description: true}},
			{method: 'bolt11', unit: 'sat', min_amount: 1, max_amount: 500000, options: {description: true}},
			{method: 'bolt12', unit: 'sat', description: true},
			{method: 'onchain', unit: 'sat', options: {confirmations: 1}},
		];
		const mint = withNut4({disabled: false, methods});
		expect(mint.getMintUnits('bolt11')).toEqual(['sat', 'usd']);
		expect(mint.getMintUnits('paypal')).toEqual([]);
		expect(mint.getMintMethod('bolt11', 'sat')).toEqual(jasmine.objectContaining({min_amount: 1, max_amount: 500000}));
		expect(mint.getMintMethod('bolt11', 'eur')).toBeNull();
		expect(mint.describesMintQuote('bolt11', 'sat')).toBeTrue();
		expect(mint.describesMintQuote('bolt12', 'sat')).toBeTrue();
		expect(mint.describesMintQuote('onchain', 'sat')).toBeFalse();
		expect(withNut4({disabled: true, methods}).getMintUnits('bolt11')).toEqual([]);
	});

	it("explains why it can't issue, per its NUT-04 settings", () => {
		expect(withNut4(null).issue_blocked).toBe("Waiting for your mint's info");
		expect(withNut4({disabled: true, methods: [{method: 'bolt11', unit: 'sat'}]}).issue_blocked).toBe(
			'Minting is disabled on your mint',
		);
		expect(withNut4({disabled: false, methods: [{method: 'bolt12', unit: 'sat'}]}).issue_blocked).toBe(
			'Your mint offers no Lightning minting',
		);
	});

	it('melts with every NUT-05 method, carrying the limits, and with none while melting is disabled', () => {
		const methods = [
			{method: 'bolt11', unit: 'sat', max_amount: 100000},
			{method: 'onchain', unit: 'sat'},
		];
		const mint = withNut4(NO_NUT4, {disabled: false, methods});
		expect(mint.melt_methods).toEqual(methods);
		expect(mint.getMeltMethod('bolt11', 'sat')).toEqual(jasmine.objectContaining({max_amount: 100000}));
		expect(mint.getMeltMethod('bolt11', 'usd')).toBeNull();
		expect(mint.getMeltMethod('bolt12', 'sat')).toBeNull();
		expect(withNut4(NO_NUT4, {disabled: true, methods}).melt_methods).toEqual([]);
		expect(withNut4(null).melt_methods).toEqual([]);
	});

	it("explains why it can't melt, per its NUT-05 settings", () => {
		expect(withNut4(null).melt_blocked).toBe("Waiting for this mint's info");
		expect(withNut4(NO_NUT4, {disabled: true, methods: []}).melt_blocked).toBe('Melting is disabled on this mint');
		expect(withNut4(NO_NUT4).melt_blocked).toBeNull();
	});
});

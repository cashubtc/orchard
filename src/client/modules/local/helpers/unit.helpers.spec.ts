/* Application Dependencies */
import {CurrencyType} from '@client/modules/cache/services/local-storage/local-storage.types';
/* Local Dependencies */
import {
	compareUnits,
	fromDisplayAmount,
	fromDisplayAmountFor,
	fromMsat,
	getUnitMeta,
	getUnitSign,
	toDisplayAmount,
	toMsat,
	toSats,
} from './unit.helpers';

describe('UnitHelpers', () => {
	describe('getUnitSign', () => {
		const glyphs = {type_btc: CurrencyType.GLYPH, type_fiat: CurrencyType.GLYPH};
		const codes = {type_btc: CurrencyType.CODE, type_fiat: CurrencyType.CODE};

		it('puts the glyph before the amount when the user prefers glyphs', () => {
			expect(getUnitSign('sat', glyphs)).toEqual({text: '₿', before: true});
			expect(getUnitSign('usd', glyphs)).toEqual({text: '$', before: true});
		});

		it('puts the code after the amount for code users and units without a glyph', () => {
			expect(getUnitSign('sat', codes)).toEqual({text: 'sat', before: false});
			expect(getUnitSign('eur', codes)).toEqual({text: 'EUR', before: false});
			expect(getUnitSign('msat', glyphs)).toEqual({text: 'msat', before: false});
			expect(getUnitSign('btc', glyphs)).toEqual({text: 'BTC', before: false});
			expect(getUnitSign('ora', glyphs)).toEqual({text: 'ora', before: false});
		});
	});

	describe('getUnitMeta', () => {
		it('should describe sat as a whole-number bitcoin unit', () => {
			expect(getUnitMeta('sat')).toEqual({
				code: 'sat',
				decimals: 0,
				divisor: 1,
				sat_divisor: 1,
				family: 'btc',
				asset: 'btc',
				icon: 'currency_bitcoin',
				glyph: '₿',
			});
		});

		it('should describe msat as its own whole-number bitcoin unit, without a glyph', () => {
			expect(getUnitMeta('msat')).toEqual({
				code: 'msat',
				decimals: 0,
				divisor: 1,
				sat_divisor: 1000,
				family: 'btc',
				asset: 'btc',
				icon: 'currency_bitcoin',
			});
		});

		it('should describe usd as a two-decimal fiat unit stored in cents', () => {
			expect(getUnitMeta('usd')).toEqual({
				code: 'USD',
				decimals: 2,
				divisor: 100,
				family: 'fiat',
				asset: 'usd',
				icon: 'attach_money',
				glyph: '$',
			});
		});

		it('should be case insensitive', () => {
			expect(getUnitMeta('USD').code).toBe('USD');
		});

		it('should treat an unknown unit as a whole-number custom unit named by its slug', () => {
			expect(getUnitMeta('ora')).toEqual({
				code: 'ora',
				decimals: 0,
				divisor: 1,
				family: 'custom',
				asset: 'custom',
				icon: 'money_bag',
			});
		});

		it('should give an unknown unit no glyph', () => {
			expect(getUnitMeta('ora').glyph).toBeUndefined();
		});
	});

	describe('toDisplayAmount', () => {
		it('should pass sat through unchanged', () => {
			expect(toDisplayAmount('sat', 123456)).toBe(123456);
		});

		it('should pass msat through unchanged', () => {
			expect(toDisplayAmount('msat', 21333)).toBe(21333);
		});

		it('should convert fiat minor units to major units', () => {
			expect(toDisplayAmount('usd', 215)).toBe(2.15);
			expect(toDisplayAmount('eur', 0)).toBe(0);
		});

		it('should convert btc, held in sats, to whole BTC', () => {
			expect(toDisplayAmount('btc', 100_000_000)).toBe(1);
			expect(toDisplayAmount('btc', 12345)).toBe(0.00012345);
		});
	});

	describe('fromDisplayAmountFor', () => {
		it('should convert display amounts back to whole base units', () => {
			expect(fromDisplayAmountFor(getUnitMeta('sat'), 2100)).toBe(2100);
			expect(fromDisplayAmountFor(getUnitMeta('msat'), 21333)).toBe(21333);
			expect(fromDisplayAmountFor(getUnitMeta('btc'), 0.00012345)).toBe(12345);
			expect(fromDisplayAmountFor(getUnitMeta('usd'), 2.15)).toBe(215);
		});

		it('should take the unit by name', () => {
			expect(fromDisplayAmount('USD', 20.5)).toBe(2050);
		});

		it('should pass a custom unit through unchanged', () => {
			expect(toDisplayAmount('ora', 3776)).toBe(3776);
		});
	});

	describe('toSats', () => {
		it('should convert each bitcoin unit to whole sats, rounding msat up', () => {
			expect(toSats('sat', 2100)).toBe(2100);
			expect(toSats('MSAT', 1500)).toBe(2);
			expect(toSats('btc', 50000)).toBe(50000);
		});

		it('should have no sats for fiat or custom units', () => {
			expect(toSats('usd', 100)).toBeNull();
			expect(toSats('ora', 100)).toBeNull();
		});
	});

	describe('toMsat and fromMsat', () => {
		it('should convert each bitcoin unit to msat and back, keeping a fraction of a sat', () => {
			expect([toMsat('sat', 25), toMsat('MSAT', 25_500), toMsat('btc', 25)]).toEqual([25_000, 25_500, 25_000]);
			expect([fromMsat('sat', 25_500), fromMsat('msat', 25_500), fromMsat('btc', 25_000)]).toEqual([25.5, 25_500, 25]);
		});

		it('should have no msat for fiat or custom units', () => {
			expect([toMsat('usd', 100), fromMsat('ora', 100)]).toEqual([null, null]);
		});
	});

	describe('compareUnits', () => {
		it('should sort bitcoin before fiat before custom, known units in registry order and custom units alphabetically', () => {
			expect(['ora', 'usd', 'btc', 'sat', 'eur', 'msat', 'abc'].sort(compareUnits)).toEqual([
				'sat',
				'msat',
				'btc',
				'usd',
				'eur',
				'abc',
				'ora',
			]);
		});
	});
});

/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
import {ThemeService} from '@client/modules/settings/services/theme/theme.service';
import {CurrencyType, ThemeType} from '@client/modules/cache/services/local-storage/local-storage.types';
/* Local Dependencies */
import {ChartService} from './chart.service';

describe('ChartService', () => {
	let service: ChartService;
	let setting_device_stub: Partial<SettingDeviceService>;

	beforeEach(() => {
		// Default device-currency settings: glyph for both BTC and fiat (matches
		// `setting-device.service.ts:121` cold-start). The formatter branches on
		// `currency.type_*` to decide between glyph (`₿`, `$`, `€`) and code
		// (`sat`, `USD`, `EUR`); these tests pin the glyph branch since that's
		// what every operator sees on first paint.
		setting_device_stub = {
			getTheme: () => ThemeType.DARK_MODE,
			getLocale: () => 'en-US',
			getCurrency: () => ({type_btc: CurrencyType.GLYPH, type_fiat: CurrencyType.GLYPH}),
		};
		TestBed.configureTestingModule({
			providers: [
				{provide: SettingDeviceService, useValue: setting_device_stub},
				{
					provide: ThemeService,
					useValue: {
						getThemeColor: (token: string): string =>
							({
								'--orc-asset-btc': '#f7931a',
								'--orc-asset-usd': '#84B08D',
								'--orc-asset-eur': '#8AAAD8',
								'--orc-asset-custom': '#A99BC9',
							})[token] ?? '#000000',
					},
				},
			],
		});
		service = TestBed.inject(ChartService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('uses the custom purple for a single custom unit alongside known units', () => {
		const color = service.getAssetColor('ora', ['sat', 'usd', 'ora']);
		expect(color).toEqual({border: '#A99BC9', bg: 'rgba(169, 155, 201, 0.15)'});
		expect(service.hexToRgba(color.border, 0.75)).toBe('rgba(169, 155, 201, 0.75)');
	});

	it('assigns distinct purple shades from the full unit list, independent of chart order or filtering', () => {
		const units = ['ora', 'hours', 'points', 'credits', 'beans', 'tickets', 'miles', 'stars', 'visits'];
		const colors = units.map((unit) => service.getAssetColor(unit, units));
		expect(new Set(colors.map((color) => color.border)).size).toBe(units.length);
		for (const unit of units) {
			const color = service.getAssetColor(unit, units);
			expect(service.getAssetColor(unit.toUpperCase(), [...units].reverse().concat(['SAT', unit.toUpperCase()]))).toEqual(color);
			expect(color.border).toMatch(/^#[0-9a-f]{6}$/i);
			expect(service.hexToRgba(color.border, 0.15)).toBe(color.bg);
		}
	});

	it('preserves known asset colors, including Bitcoin denominations', () => {
		for (const unit of ['sat', 'MSAT', 'btc']) expect(service.getAssetColor(unit).border).toBe('#f7931a');
		expect(service.getAssetColor('USD').border).toBe('#84B08D');
		expect(service.getAssetColor('eur').border).toBe('#8AAAD8');
	});

	describe('formatTooltipAmount', () => {
		it('formats sat as a glyph-prefixed integer with locale grouping', () => {
			expect(service.formatTooltipAmount(162, 'sat')).toBe('₿162');
			expect(service.formatTooltipAmount(1234567, 'sat')).toBe('₿1,234,567');
		});

		it('formats msat with its code, as it has no glyph', () => {
			expect(service.formatTooltipAmount(21333, 'msat')).toBe('21,333 msat');
		});

		it('formats btc as 8-decimal full string', () => {
			expect(service.formatTooltipAmount(0.00012345, 'btc')).toBe('0.00012345 BTC');
			expect(service.formatTooltipAmount(1, 'btc')).toBe('1.00000000 BTC');
		});

		it('formats usd as $-prefixed 2-decimal — input is ALREADY dollars, not cents', () => {
			// The chart pipeline divides cents by 100 in `getAmountData` before
			// reaching the tooltip callback, so 1.61 here represents 161 cents
			// of fee revenue. A formatter that re-divides by 100 produces $0.02
			// — exactly the bug this test prevents.
			expect(service.formatTooltipAmount(1.61, 'usd')).toBe('$1.61');
			expect(service.formatTooltipAmount(0, 'usd')).toBe('$0.00');
			expect(service.formatTooltipAmount(1234.5, 'usd')).toBe('$1,234.50');
		});

		it('formats eur as €-prefixed 2-decimal — input is ALREADY euros, not cents', () => {
			expect(service.formatTooltipAmount(1.63, 'eur')).toBe('€1.63');
			expect(service.formatTooltipAmount(0, 'eur')).toBe('€0.00');
		});

		it('labels a custom unit with its own code and no decimals', () => {
			expect(service.formatTooltipAmount(42, 'unknown')).toBe('42 unknown');
			expect(service.formatTooltipAmount(3776, 'ora')).toBe('3,776 ora');
		});

		it('formats sat as code suffix when type_btc is CODE instead of GLYPH', () => {
			// When the operator switches device-currency to "code" the formatter
			// must drop the glyph and append the unit code.
			(setting_device_stub as {getCurrency: () => unknown}).getCurrency = () => ({
				type_btc: CurrencyType.CODE,
				type_fiat: CurrencyType.GLYPH,
			});
			expect(service.formatTooltipAmount(162, 'sat')).toBe('162 sat');
		});

		it('formats usd/eur as code suffix when type_fiat is CODE instead of GLYPH', () => {
			(setting_device_stub as {getCurrency: () => unknown}).getCurrency = () => ({
				type_btc: CurrencyType.GLYPH,
				type_fiat: CurrencyType.CODE,
			});
			expect(service.formatTooltipAmount(1.61, 'usd')).toBe('1.61 USD');
			expect(service.formatTooltipAmount(1.63, 'eur')).toBe('1.63 EUR');
		});
	});

	describe('formatChartTooltipLabel', () => {
		const context = (label: string, unit: string, y: number) => ({dataset: {label, unit}, parsed: {y}});

		it('signs each point with its dataset chart unit', () => {
			expect(service.formatChartTooltipLabel(context('MSAT Gen 0', 'sat', 22))).toBe('MSAT Gen 0: ₿22');
			expect(service.formatChartTooltipLabel(context('USD', 'usd', 2.15))).toBe('USD: $2.15');
			expect(service.formatChartTooltipLabel(context('ORA', 'ora', 3776))).toBe('ORA: 3,776 ora');
		});

		it('follows the code setting', () => {
			(setting_device_stub as {getCurrency: () => unknown}).getCurrency = () => ({
				type_btc: CurrencyType.CODE,
				type_fiat: CurrencyType.CODE,
			});
			expect(service.formatChartTooltipLabel(context('BTC Gen 0', 'sat', 20000))).toBe('BTC Gen 0: 20,000 sat');
			expect(service.formatChartTooltipLabel(context('USD', 'usd', 2.15))).toBe('USD: 2.15 USD');
		});
	});

	describe('formatOracleTooltipLabel', () => {
		// `formatOracleTooltipLabel` is the Chart.js tooltip-label callback the
		// dashboard charts wire in. It receives `context.raw.y_original` and
		// `context.raw.y_converted` (the latter populated only when the unit is
		// oracle-eligible — bitcoin units, relabelled sat by convertChartDataWithOracle).
		// y_original is in CHART UNITS (already converted upstream; sats for bitcoin units).
		// y_converted, when present, is in USD CENTS (oracleConvertToUSDCents
		// returns cents — see oracle.helpers.ts:16). The /100 in the converted
		// branch is therefore correct: it turns cents into dollars.

		it('formats a non-oracle fiat point with just the original line', () => {
			// usd is not oracle-eligible (no btc/sat conversion needed), so
			// y_converted is null and the oracle branch is skipped.
			const ctx = {
				dataset: {label: 'USD'},
				raw: {y_original: 1.61, y_converted: null, unit: 'usd'},
				parsed: {y: 1.61},
			};
			expect(service.formatOracleTooltipLabel(ctx, false)).toBe('USD: $1.61');
		});

		it('formats a sat point with no oracle conversion when oracle is off', () => {
			const ctx = {
				dataset: {label: 'SAT'},
				raw: {y_original: 162, y_converted: 14000, unit: 'sat'},
				parsed: {y: 162},
			};
			expect(service.formatOracleTooltipLabel(ctx, false)).toBe('SAT: ₿162');
		});

		it('appends oracle USD conversion when oracle is on for an eligible unit', () => {
			// y_converted = 14000 cents = $140.00 — the /100 in the converted
			// branch is correct because
			// `oracleConvertToUSDCents` returns cents.
			const ctx = {
				dataset: {label: 'SAT'},
				raw: {y_original: 162, y_converted: 14000, unit: 'sat'},
				parsed: {y: 162},
			};
			expect(service.formatOracleTooltipLabel(ctx, true)).toBe('SAT: ₿162 ($140.00)');
		});

		it('does not append oracle conversion for ineligible units even when oracle is on', () => {
			// usd/eur are display-only fiats; the resolver does not produce a
			// y_converted for them (eligibleForOracleConversion is false), so
			// the converted branch must not fire even when the operator has
			// oracle enabled.
			const ctx = {
				dataset: {label: 'EUR'},
				raw: {y_original: 1.63, y_converted: null, unit: 'eur'},
				parsed: {y: 1.63},
			};
			expect(service.formatOracleTooltipLabel(ctx, true)).toBe('EUR: €1.63');
		});

		it('falls back to bare numeric label when raw point is not an OracleChartDataPoint', () => {
			// Some chart paths produce plain `{x, y}` points without the oracle
			// metadata; the formatter must degrade gracefully.
			const ctx = {
				dataset: {label: 'COUNT'},
				raw: {x: 1, y: 5},
				parsed: {y: 5},
			};
			expect(service.formatOracleTooltipLabel(ctx, false)).toBe('COUNT: 5');
		});
	});

	describe('getCategoricalColor', () => {
		it('returns the six base hues first, then derived shades, cycling by index', () => {
			expect(service.categorical_palette_size).toBe(18);
			// The first six indices are the user-supplied base palette
			expect(service.getCategoricalColor(0).border).toBe('#4BE0D8');
			expect(service.getCategoricalColor(5).border).toBe('#06B4EA');
			// Later indices derive related shades (not one of the base hues)
			expect(service.getCategoricalColor(6).border).not.toBe('#4BE0D8');
			// Index wraps around the full palette
			expect(service.getCategoricalColor(18).border).toBe(service.getCategoricalColor(0).border);
			// bg is a translucent rgba of the border colour
			expect(service.getCategoricalColor(0).bg).toContain('rgba(');
		});
	});
});

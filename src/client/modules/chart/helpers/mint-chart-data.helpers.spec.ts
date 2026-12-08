/* Vendor Dependencies */
import {DateTime} from 'luxon';
/* Application Dependencies */
import {getUnitMeta} from '@client/modules/local/helpers/unit.helpers';
/* Local Dependencies */
import {
	convertChartDataWithOracle,
	correctLastPointWithLiveBalance,
	getAmountData,
	getChartUnit,
	toChartAmountFor,
} from './mint-chart-data.helpers';
/* Shared Dependencies */
import {AnalyticsInterval} from '@shared/generated.types';

describe('mint-chart-data.helpers', () => {
	describe('getChartUnit', () => {
		it('plots bitcoin units in sat and other units as themselves', () => {
			expect(['sat', 'msat', 'btc', 'usd', 'ora'].map((unit) => getChartUnit(unit))).toEqual(['sat', 'sat', 'sat', 'usd', 'ora']);
		});
	});

	describe('toChartAmountFor', () => {
		it('plots every bitcoin unit in sats, rounding msat up', () => {
			expect(toChartAmountFor(getUnitMeta('sat'), 21333)).toBe(21333);
			expect(toChartAmountFor(getUnitMeta('msat'), 21333)).toBe(22);
			expect(toChartAmountFor(getUnitMeta('btc'), 50000)).toBe(50000);
		});

		it('plots other units in their display units', () => {
			expect(toChartAmountFor(getUnitMeta('usd'), 215)).toBe(2.15);
			expect(toChartAmountFor(getUnitMeta('ora'), 3776)).toBe(3776);
		});
	});

	describe('getAmountData', () => {
		it('sums chart amounts when cumulative', () => {
			expect(getAmountData([1, 2], {1: 1000, 2: 2000}, 'msat', true)).toEqual([
				{x: 1000, y: 1},
				{x: 2000, y: 3},
			]);
		});

		it('totals in base units, so rounded msat deltas never drift', () => {
			expect(getAmountData([1, 2], {1: 1500, 2: -1500}, 'msat', true)).toEqual([
				{x: 1000, y: 2},
				{x: 2000, y: 0},
			]);
		});
	});

	describe('correctLastPointWithLiveBalance', () => {
		it('converts the live balance into the chart unit', () => {
			const now = DateTime.now().startOf('day').toMillis();
			expect(correctLastPointWithLiveBalance([{x: now, y: 1}], 21333, 'msat', AnalyticsInterval.Day)).toEqual([{x: now, y: 22}]);
		});
	});

	describe('convertChartDataWithOracle', () => {
		const oracle_map = new Map([[0, 100_000]]);
		const convert = (y: number, unit: string) => convertChartDataWithOracle([{x: 0, y}], unit, oracle_map, true)[0];

		it('prices the sats of each bitcoin unit, keeping the original and labelling it sat', () => {
			expect(convert(50000, 'sat')).toEqual(jasmine.objectContaining({y: 5000, y_original: 50000, y_converted: 5000, unit: 'sat'}));
			expect(convert(50000, 'msat')).toEqual(jasmine.objectContaining({y_converted: 5000, unit: 'sat'}));
			expect(convert(50000, 'btc')).toEqual(jasmine.objectContaining({y_converted: 5000, unit: 'sat'}));
		});

		it('leaves units the oracle cannot price as they are', () => {
			expect(convert(1.61, 'usd')).toEqual(jasmine.objectContaining({y: 1.61, y_converted: null, unit: 'usd'}));
		});
	});
});

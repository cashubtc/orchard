/* Native Dependencies */
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
/* Local Dependencies */
import {
	buildBalanceCells,
	buildUnitChips,
	findEcashOrchardMint,
	getBalanceCellsWidth,
	getEcashPageUnit,
	getMintRestoreUrls,
	isEcashBackupDue,
} from './ecash-general.helpers';

describe('getMintRestoreUrls', () => {
	it('takes the first URL of each mint, leaving out a mint without a public URL', () => {
		const mint = (id: string, urls: string[]) => new EcashMint({id, urls, is_orchard: false, created_at: 0, info: null});
		const mints = [
			mint('kelp', ['https://kelp.example', 'http://kelp.onion']),
			mint('orchard', []),
			mint('cedar', ['https://cedar.example']),
		];
		expect(getMintRestoreUrls(mints)).toEqual(['https://kelp.example', 'https://cedar.example']);
	});
});

describe('buildUnitChips', () => {
	it('offers every unit at 0, sums balances across mints, and sorts bitcoin first', () => {
		const balances = [
			new EcashBalance({mint_id: 'a', unit: 'SAT', balance: 100}),
			new EcashBalance({mint_id: 'b', unit: 'sat', balance: 50}),
		];
		expect(buildUnitChips(['usd', 'eur', 'sat'], balances)).toEqual([
			{unit: 'sat', amount: 150},
			{unit: 'usd', amount: 0},
			{unit: 'eur', amount: 0},
		]);
	});

	it('adds units only held, not offered', () => {
		expect(buildUnitChips([], [new EcashBalance({mint_id: 'a', unit: 'usd', balance: 25})])).toEqual([{unit: 'usd', amount: 25}]);
	});
});

describe('getEcashPageUnit', () => {
	const balances = [
		new EcashBalance({mint_id: 'a', unit: 'USD', balance: 25}),
		new EcashBalance({mint_id: 'b', unit: 'sat', balance: 0}),
		new EcashBalance({mint_id: 'c', unit: 'eur', balance: 10}),
	];

	it('keeps the picked unit while the wallet holds it', () => {
		expect(getEcashPageUnit(balances, 'usd')).toBe('usd');
	});

	it('falls back to the first unit held, bitcoin first, when none is picked or the picked one is spent', () => {
		expect(getEcashPageUnit(balances, null)).toBe('usd');
		expect(getEcashPageUnit(balances, 'sat')).toBe('usd');
		expect(getEcashPageUnit([...balances, new EcashBalance({mint_id: 'b', unit: 'sat', balance: 1})], null)).toBe('sat');
	});

	it('shows sat while the wallet holds nothing', () => {
		expect(getEcashPageUnit([], 'usd')).toBe('sat');
	});
});

describe('findEcashOrchardMint', () => {
	it('finds the Orchard mint, or none', () => {
		const kelp = new EcashMint({id: 'kelp', urls: [], is_orchard: false, created_at: 0, info: null});
		const orchard = new EcashMint({id: 'orchard', urls: [], is_orchard: true, created_at: 0, info: null});
		expect(findEcashOrchardMint([kelp, orchard])).toBe(orchard);
		expect(findEcashOrchardMint([kelp])).toBeNull();
	});
});

describe('isEcashBackupDue', () => {
	const held = [new EcashBalance({mint_id: 'a', unit: 'sat', balance: 0}), new EcashBalance({mint_id: 'b', unit: 'usd', balance: 5})];

	it('is due once the wallet holds ecash its words were never written down for', () => {
		expect(isEcashBackupDue(new EcashSeed({created_at: 0, backed_up_at: null}), held)).toBeTrue();
	});

	it('is not due once backed up, while the wallet holds nothing, or without a seed', () => {
		expect(isEcashBackupDue(new EcashSeed({created_at: 0, backed_up_at: 1700000000}), held)).toBeFalse();
		expect(isEcashBackupDue(new EcashSeed({created_at: 0, backed_up_at: null}), [held[0]])).toBeFalse();
		expect(isEcashBackupDue(null, held)).toBeFalse();
	});
});

describe('buildBalanceCells', () => {
	it('gives digits in any script a full cell and separators a narrow one', () => {
		const widths = (text: string) => buildBalanceCells(text).map((cell) => cell.width);
		expect(widths('2,100')).toEqual([0.665, 0.24, 0.665, 0.665, 0.665]);
		expect(widths('١٬٢٣')).toEqual([0.665, 0.24, 0.665, 0.665]);
		expect(getBalanceCellsWidth(buildBalanceCells('1.5'))).toBeCloseTo(1.57);
	});
});

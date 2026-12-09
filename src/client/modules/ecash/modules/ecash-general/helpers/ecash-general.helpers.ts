/* Application Dependencies */
import {compareUnits} from '@client/modules/local/helpers/unit.helpers';
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {EcashBalanceCell} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

const BALANCE_DIGIT_EM = 0.665;
const BALANCE_SEPARATOR_EM = 0.24;

/**
 * The URL a restoring wallet adds for each wallet mint: its first public one
 * @param {EcashMint[]} mints - The wallet's mints
 * @returns {string[]} One URL per mint, leaving out a mint without a public URL
 */
export function getMintRestoreUrls(mints: EcashMint[]): string[] {
	return mints.map((mint) => mint.urls[0]).filter((url): url is string => !!url);
}

/**
 * One chip per unit offered or held, with the balances summed, bitcoin first
 * @param {string[]} units - Units the mints offer
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @returns {Required<CashuUnitChip>[]} The chips; 0 for units with no balance
 */
export function buildUnitChips(units: string[], balances: EcashBalance[]): Required<CashuUnitChip>[] {
	const totals = new Map<string, number>(units.map((unit) => [unit.toLowerCase(), 0]));
	for (const {unit, balance} of balances) {
		const key = unit.toLowerCase();
		totals.set(key, (totals.get(key) ?? 0) + balance);
	}
	return [...totals].map(([unit, amount]) => ({unit, amount})).sort((a, b) => compareUnits(a.unit, b.unit));
}

/**
 * The unit the wallet page shows: the picked one while the wallet holds it, else the first one held, bitcoin first, else sat
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string | null} selected - The unit last picked on the page
 * @returns {string} The unit
 */
export function getEcashPageUnit(balances: EcashBalance[], selected: string | null): string {
	const held = buildUnitChips(
		[],
		balances.filter((balance) => balance.balance > 0),
	).map((chip) => chip.unit);
	return held.find((unit) => unit === selected) ?? held[0] ?? 'sat';
}

/**
 * The Orchard mint among the wallet's mints, the only one ecash is issued from
 * @param {EcashMint[]} mints - The wallet's mints
 * @returns {EcashMint | null} The Orchard mint, or null when the wallet has none
 */
export function findEcashOrchardMint(mints: EcashMint[]): EcashMint | null {
	return mints.find((mint) => mint.is_orchard) ?? null;
}

/**
 * Whether the wallet holds ecash its recovery words were never written down for
 * @param {EcashSeed | null} seed - The wallet's seed, null before the wallet's first use or when it failed to load
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @returns {boolean} A backup is due
 */
export function isEcashBackupDue(seed: EcashSeed | null, balances: EcashBalance[]): boolean {
	return !!seed && !seed.backed_up_at && balances.some((balance) => balance.balance > 0);
}

/**
 * Lays a formatted balance out in fixed-width cells, so its digits don't shift while it counts
 * @param {string} text - The balance in the locale's format
 * @returns {EcashBalanceCell[]} Each character with its cell width in ems
 */
export function buildBalanceCells(text: string): EcashBalanceCell[] {
	return [...text].map((char) => ({char, width: /\p{Nd}/u.test(char) ? BALANCE_DIGIT_EM : BALANCE_SEPARATOR_EM}));
}

/**
 * How wide a balance's cells are together
 * @param {EcashBalanceCell[]} cells - The balance's cells
 * @returns {number} The width in ems
 */
export function getBalanceCellsWidth(cells: EcashBalanceCell[]): number {
	return cells.reduce((width, cell) => width + cell.width, 0);
}

/* Application Dependencies */
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import {OrchardErrorCode} from '#server/modules/error/error.types';

/** Cashu units are free-form strings; mints conventionally use lowercase slugs */
const MINT_UNIT_PATTERN = /^[a-z0-9_-]{1,32}$/;

/** Units denominated in bitcoin, with the msat one amount of each is worth; btc amounts are sats, per NUT-01 */
const MSAT_PER_BITCOIN_UNIT: Readonly<Record<string, number>> = {sat: 1000, msat: 1, btc: 1000};

/**
 * Whether a mint unit is denominated in bitcoin.
 * @param {string | null} unit - The unit as stored by the mint
 * @returns {boolean} True for sat, msat and btc, in any case
 */
export function isBitcoinUnit(unit: string | null): boolean {
	return msatPerUnit(unit) !== null;
}

/**
 * The msat one amount of a mint unit is worth.
 * @param {string | null} unit - The unit as stored by the mint
 * @returns {number | null} The msat per amount, in any case; null for units not denominated in bitcoin
 */
export function msatPerUnit(unit: string | null): number | null {
	const key = unit?.toLowerCase() ?? '';
	return Object.hasOwn(MSAT_PER_BITCOIN_UNIT, key) ? MSAT_PER_BITCOIN_UNIT[key] : null;
}

/**
 * Normalizes a client-supplied mint unit to its lowercase slug form.
 * @param {string} unit - The unit as supplied by the caller
 * @returns {string} The normalized unit
 * @throws {OrchardApiError} When the unit is not a valid unit slug
 */
export function normalizeMintUnit(unit: string): string {
	const normalized_unit = unit.trim().toLowerCase();
	if (MINT_UNIT_PATTERN.test(normalized_unit)) return normalized_unit;
	throw new OrchardApiError({
		code: OrchardErrorCode.MintUnitInvalidError,
		details: `Invalid mint unit "${unit}". Units must be 1-32 characters of a-z, 0-9, underscore or hyphen.`,
	});
}

/**
 * Normalizes an optional list of client-supplied mint units.
 * @param {string[]} [units] - The units as supplied by the caller
 * @returns {string[] | undefined} The normalized units, or undefined when none were supplied
 * @throws {OrchardApiError} When any unit is not a valid unit slug
 */
export function normalizeMintUnits(units?: string[]): string[] | undefined {
	return units?.map((unit) => normalizeMintUnit(unit));
}

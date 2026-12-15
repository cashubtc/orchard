/* Application Dependencies */
import {Currency, CurrencyType} from '@client/modules/cache/services/local-storage/local-storage.types';
/* Native Dependencies */
import {UnitFamily, UnitMeta, UnitSign} from '@client/modules/local/types/unit.types';

/* Entry order is the sort order within a family */
const KNOWN_UNITS: Record<string, UnitMeta> = {
	sat: {code: 'sat', decimals: 0, divisor: 1, sat_divisor: 1, family: 'btc', asset: 'btc', icon: 'currency_bitcoin', glyph: '₿'},
	msat: {code: 'msat', decimals: 0, divisor: 1, sat_divisor: 1000, family: 'btc', asset: 'btc', icon: 'currency_bitcoin'},
	btc: {code: 'BTC', decimals: 8, divisor: 100_000_000, sat_divisor: 1, family: 'btc', asset: 'btc', icon: 'currency_bitcoin'},
	usd: {code: 'USD', decimals: 2, divisor: 100, family: 'fiat', asset: 'usd', icon: 'attach_money', glyph: '$'},
	eur: {code: 'EUR', decimals: 2, divisor: 100, family: 'fiat', asset: 'eur', icon: 'euro', glyph: '€'},
};

const KNOWN_UNIT_ORDER = Object.keys(KNOWN_UNITS);

const UNIT_FAMILY_ORDER: UnitFamily[] = ['btc', 'fiat', 'custom'];

/**
 * Looks up display metadata for a Cashu unit.
 * Units are free-form strings, so anything Orchard has no entry for is treated as a whole-number custom unit.
 * Hoist this out of loops rather than calling it per item.
 * @param {string} unit - The unit as advertised by the mint
 * @returns {UnitMeta} Display metadata for the unit
 */
export function getUnitMeta(unit: string): UnitMeta {
	const unit_lower = unit?.toLowerCase() ?? '';
	return (
		KNOWN_UNITS[unit_lower] ?? {
			code: unit_lower,
			decimals: 0,
			divisor: 1,
			family: 'custom',
			asset: 'custom',
			icon: 'money_bag',
		}
	);
}

/**
 * The unit sign an amount is shown with, following the user's currency setting
 * @param {UnitMeta} meta - Metadata for the unit the amount is in
 * @param {Currency} currency - The user's glyph or code preference for bitcoin and fiat
 * @returns {UnitSign} A glyph before the amount, or the unit code after it
 */
export function getUnitSignFor(meta: UnitMeta, currency: Currency): UnitSign {
	const type = meta.family === 'btc' ? currency.type_btc : meta.family === 'fiat' ? currency.type_fiat : CurrencyType.CODE;
	const glyph = type === CurrencyType.GLYPH ? meta.glyph : undefined;
	return glyph ? {text: glyph, before: true} : {text: meta.code, before: false};
}

/**
 * The unit sign an amount is shown with, following the user's currency setting
 * @param {string} unit - The unit the amount is in
 * @param {Currency} currency - The user's glyph or code preference for bitcoin and fiat
 * @returns {UnitSign} A glyph before the amount, or the unit code after it
 */
export function getUnitSign(unit: string, currency: Currency): UnitSign {
	return getUnitSignFor(getUnitMeta(unit), currency);
}

/**
 * Converts an amount from a unit's stored base units to its display units.
 * @param {UnitMeta} meta - Metadata for the unit
 * @param {number} amount - The amount in base units
 * @returns {number} The amount in display units
 */
export function toDisplayAmountFor(meta: UnitMeta, amount: number): number {
	return amount / meta.divisor;
}

/**
 * Converts an amount from the unit's stored base units to its display units.
 * @param {string} unit - The unit the amount is denominated in
 * @param {number} amount - The amount in base units
 * @returns {number} The amount in display units
 */
export function toDisplayAmount(unit: string, amount: number): number {
	return toDisplayAmountFor(getUnitMeta(unit), amount);
}

/**
 * Converts an amount from a unit's display units back to its stored base units.
 * @param {UnitMeta} meta - Metadata for the unit
 * @param {number} amount - The amount in display units
 * @returns {number} The amount in whole base units
 */
export function fromDisplayAmountFor(meta: UnitMeta, amount: number): number {
	return Math.round(amount * meta.divisor);
}

/**
 * Converts an amount from the unit's display units back to its stored base units.
 * @param {string} unit - The unit the amount is denominated in
 * @param {number} amount - The amount in display units
 * @returns {number} The amount in whole base units
 */
export function fromDisplayAmount(unit: string, amount: number): number {
	return fromDisplayAmountFor(getUnitMeta(unit), amount);
}

/**
 * Converts an amount in a bitcoin unit's stored base units to sats.
 * @param {UnitMeta} meta - Metadata for the unit
 * @param {number} amount - The amount in base units
 * @returns {number | null} The amount in whole sats (msat rounds up), or null for units that are not bitcoin
 */
export function toSatsFor(meta: UnitMeta, amount: number): number | null {
	if (meta.family !== 'btc') return null;
	return Math.ceil(amount / meta.sat_divisor);
}

/**
 * Converts an amount in a bitcoin unit's stored base units to sats.
 * @param {string} unit - The unit the amount is denominated in
 * @param {number} amount - The amount in base units
 * @returns {number | null} The amount in whole sats (msat rounds up), or null for units that are not bitcoin
 */
export function toSats(unit: string, amount: number): number | null {
	return toSatsFor(getUnitMeta(unit), amount);
}

/**
 * Converts an amount in a bitcoin unit's stored base units to msat.
 * @param {string} unit - The unit the amount is denominated in
 * @param {number} amount - The amount in base units
 * @returns {number | null} The amount in msat, or null for units that are not bitcoin
 */
export function toMsat(unit: string, amount: number): number | null {
	const meta = getUnitMeta(unit);
	const msat = getUnitMeta('msat');
	if (meta.family !== 'btc' || msat.family !== 'btc') return null;
	return (amount * msat.sat_divisor) / meta.sat_divisor;
}

/**
 * Converts an amount in msat to a bitcoin unit's stored base units.
 * @param {string} unit - The unit to convert to
 * @param {number} amount_msat - The amount in msat
 * @returns {number | null} The amount in base units, or null for units that are not bitcoin
 */
export function fromMsat(unit: string, amount_msat: number): number | null {
	const meta = getUnitMeta(unit);
	const msat = getUnitMeta('msat');
	if (meta.family !== 'btc' || msat.family !== 'btc') return null;
	return (amount_msat * meta.sat_divisor) / msat.sat_divisor;
}

/**
 * Sorts units bitcoin first, then fiat, then custom; known units in registry order within a family, custom units alphabetically.
 * @param {string} a - The first unit
 * @param {string} b - The second unit
 * @returns {number} Negative when a sorts first, positive when b does
 */
export function compareUnits(a: string, b: string): number {
	const family = (unit: string) => UNIT_FAMILY_ORDER.indexOf(getUnitMeta(unit).family);
	const position = (unit: string) => KNOWN_UNIT_ORDER.indexOf(unit.toLowerCase());
	return family(a) - family(b) || position(a) - position(b) || a.localeCompare(b);
}

/* Application Dependencies */
import {Currency, CurrencyType} from '@client/modules/cache/services/local-storage/local-storage.types';
/* Native Dependencies */
import {UnitFamily, UnitMeta, UnitSign} from '@client/modules/local/types/unit.types';

const KNOWN_UNITS: Record<string, UnitMeta> = {
	sat: {code: 'sat', decimals: 0, divisor: 1, family: 'btc', asset: 'btc', icon: 'currency_bitcoin', glyph: '₿'},
	msat: {code: 'sat', decimals: 0, divisor: 1000, family: 'btc', asset: 'btc', icon: 'currency_bitcoin', glyph: '₿'},
	btc: {code: 'BTC', decimals: 8, divisor: 100_000_000, family: 'btc', asset: 'btc', icon: 'currency_bitcoin', glyph: '₿'},
	usd: {code: 'USD', decimals: 2, divisor: 100, family: 'fiat', asset: 'usd', icon: 'attach_money', glyph: '$'},
	eur: {code: 'EUR', decimals: 2, divisor: 100, family: 'fiat', asset: 'eur', icon: 'euro', glyph: '€'},
};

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
 * Symbol to render alongside an amount, falling back to the unit code.
 * @param {UnitMeta} meta - Metadata for the unit
 * @returns {string} The glyph, or the unit code when it has none
 */
export function getUnitSymbol(meta: UnitMeta): string {
	return meta.glyph ?? meta.code;
}

/**
 * The unit sign an amount is shown with, following the user's currency setting as the localAmount pipe does
 * @param {string} unit - The unit the amount is in
 * @param {Currency} currency - The user's glyph or code preference for bitcoin and fiat
 * @returns {UnitSign} A glyph before the amount, or the unit code after it
 */
export function getUnitSign(unit: string, currency: Currency): UnitSign {
	const meta = getUnitMeta(unit);
	const type = meta.family === 'btc' ? currency.type_btc : meta.family === 'fiat' ? currency.type_fiat : CurrencyType.CODE;
	const glyph = type === CurrencyType.GLYPH && !(meta.family === 'btc' && meta.decimals > 0) ? meta.glyph : undefined;
	return glyph ? {text: glyph, before: true} : {text: meta.code, before: false};
}

/**
 * Converts an amount from a unit's stored base units to its display units.
 * @param {UnitMeta} meta - Metadata for the unit
 * @param {number} amount - The amount in base units
 * @param {'up' | 'down'} round - Which way a whole-number unit rounds; down keeps a limit from being overshot
 * @returns {number} The amount in display units
 */
export function toDisplayAmountFor(meta: UnitMeta, amount: number, round: 'up' | 'down' = 'up'): number {
	if (meta.divisor === 1) return amount;
	/* Whole-number units round to a whole display unit; fractional units keep their remainder */
	if (meta.decimals > 0) return amount / meta.divisor;
	return round === 'up' ? Math.ceil(amount / meta.divisor) : Math.floor(amount / meta.divisor);
}

/**
 * Converts an amount from the unit's stored base units to its display units.
 * @param {string} unit - The unit the amount is denominated in
 * @param {number} amount - The amount in base units
 * @param {'up' | 'down'} round - Which way a whole-number unit rounds; down keeps a limit from being overshot
 * @returns {number} The amount in display units
 */
export function toDisplayAmount(unit: string, amount: number, round: 'up' | 'down' = 'up'): number {
	return toDisplayAmountFor(getUnitMeta(unit), amount, round);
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
 * @param {string} unit - The unit the amount is denominated in
 * @param {number} amount - The amount in base units
 * @returns {number | null} The amount in whole sats (msat rounds up), or null for units that are not bitcoin
 */
export function toSats(unit: string, amount: number): number | null {
	const meta = getUnitMeta(unit);
	if (meta.family !== 'btc') return null;
	return Math.round(toDisplayAmountFor(meta, amount) * 10 ** meta.decimals);
}

/**
 * Sorts units bitcoin first, then fiat, then custom, alphabetically within a family.
 * @param {string} a - The first unit
 * @param {string} b - The second unit
 * @returns {number} Negative when a sorts first, positive when b does
 */
export function compareUnits(a: string, b: string): number {
	const rank = (unit: string) => UNIT_FAMILY_ORDER.indexOf(getUnitMeta(unit).family);
	return rank(a) - rank(b) || a.localeCompare(b);
}

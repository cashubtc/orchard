export type UnitFamily = 'btc' | 'fiat' | 'custom';

/** Presentation identity of a unit. Matches the `--orc-asset-*` tokens and the `graphic-asset-*` / `coin-*` classes. */
export type UnitAsset = 'btc' | 'usd' | 'eur' | 'custom';

interface UnitMetaBase {
	/** Label to render alongside an amount */
	code: string;
	/** Fraction digits to display */
	decimals: number;
	/** Base units stored per display unit */
	divisor: number;
	asset: UnitAsset;
	/** Material symbol representing the unit */
	icon: string;
	/** Currency symbol, where the unit has one */
	glyph?: string;
}

interface UnitMetaBitcoin extends UnitMetaBase {
	family: 'btc';
	/** Base units stored per sat */
	sat_divisor: number;
}

interface UnitMetaOther extends UnitMetaBase {
	family: Exclude<UnitFamily, 'btc'>;
}

export type UnitMeta = UnitMetaBitcoin | UnitMetaOther;

/** The unit shown with an amount: a glyph before it, or a code after it */
export type UnitSign = {
	text: string;
	before: boolean;
};

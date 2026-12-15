/* Application Dependencies */
import {oracleConvertToUSDCents, eligibleForOracleConversion} from '@client/modules/bitcoin/helpers/oracle.helpers';
/* Native Dependencies */
import {MintBalance} from '@client/modules/mint/classes/mint-balance.class';
import {MintKeyset} from '@client/modules/mint/classes/mint-keyset.class';
import {getSolvencyMultiple, roundSolvencyMultiple} from '@client/modules/mint/helpers/mint-solvency.helpers';

export class MintGeneralBalanceRow {
	is_bitcoin: boolean;
	unit_reserves: string;
	unit_mint: string;
	liabilities: number;
	input_fee_ppk: number;
	active: boolean;
	derivation_path_index: number;
	first_seen: number | null;
	assets: number | null;
	assets_oracle: number | null;
	fees: number | null;

	private readonly oracle_price: number | null;

	/** How many times the reserves cover this unit's liabilities, rounded for display */
	public get solvency(): number | null {
		const multiple = getSolvencyMultiple(this.assets, this.liabilities, this.unit_mint);
		return multiple === null ? null : roundSolvencyMultiple(multiple);
	}

	/** Liabilities in USD cents, converted from the row's total so per-keyset rounding never adds up */
	public get liabilities_oracle(): number | null {
		return oracleConvertToUSDCents(this.liabilities, this.oracle_price, this.unit_mint);
	}

	/** Fees in USD cents, converted from the row's total */
	public get fees_oracle(): number | null {
		return oracleConvertToUSDCents(this.fees, this.oracle_price, this.unit_mint);
	}

	constructor(balance: MintBalance | undefined, assets: number | null, keyset: MintKeyset, oracle_price: number | null) {
		this.unit_reserves = 'sat';
		this.unit_mint = keyset.unit;
		this.is_bitcoin = eligibleForOracleConversion(this.unit_mint);
		this.oracle_price = oracle_price;
		this.liabilities = balance?.balance ?? 0;
		this.fees = keyset.fees_paid ?? null;
		this.input_fee_ppk = keyset.input_fee_ppk;
		this.active = keyset.active;
		this.assets = assets;
		this.assets_oracle = oracleConvertToUSDCents(this.assets, oracle_price, this.unit_reserves);
		this.derivation_path_index = keyset.derivation_path_index;
		this.first_seen = keyset.valid_from;
	}
}

/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, signal} from '@angular/core';
/* Application Dependencies */
import {LightningAccount} from '@client/modules/lightning/classes/lightning-account.class';
import {TaprootAssets} from '@client/modules/tapass/classes/taproot-assets.class';
import {OrchardError} from '@client/modules/error/types/error.types';
import {BitcoinOraclePrice} from '@client/modules/bitcoin/classes/bitcoin-oracle-price.class';
import {oracleConvertToUSDCents} from '@client/modules/bitcoin/helpers/oracle.helpers';

type TableRow = TableRowBitcoin | TableRowTaprootAssets;

type TableRowBitcoin = {
	type: 'bitcoin';
	unit: string;
	amount: number;
	amount_oracle: number | null;
	utxos: number;
	utxo_sizes: number[];
	error?: boolean;
};

type TableRowTaprootAssets = {
	type: 'taproot_assets';
	unit: string;
	group_key?: string;
	amount: number;
	decimal_display: number;
	utxos: number;
	utxo_sizes: number[];
	error?: boolean;
	asset_version: string;
	asset_type: string;
};

@Component({
	selector: 'orc-bitcoin-general-wallet-summary',
	standalone: false,
	templateUrl: './bitcoin-general-wallet-summary.component.html',
	styleUrl: './bitcoin-general-wallet-summary.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BitcoinGeneralWalletSummaryComponent {
	public enabled_lightning = input.required<boolean>();
	public enabled_taproot_assets = input.required<boolean>();
	public enabled_oracle = input.required<boolean>();
	public bitcoin_oracle_price = input.required<BitcoinOraclePrice | null>();
	public errors_lightning = input.required<OrchardError[]>();
	public errors_taproot_assets = input.required<OrchardError[]>();
	public lightning_accounts = input.required<LightningAccount[]>();
	public taproot_assets = input.required<TaprootAssets>();

	public expanded = signal<Record<string, boolean>>({});

	public rows = computed<TableRow[]>(() => {
		const hot_coins = this.getHotBalanceBitcoin();
		const hot_coins_taproot_assets = this.getHotBalancesTaprootAssets();
		return hot_coins ? [hot_coins, ...hot_coins_taproot_assets] : hot_coins_taproot_assets;
	});

	private getHotBalanceBitcoin(): TableRow | null {
		if (!this.enabled_lightning()) return null;
		const amount = this.getLightningWalletBalance();
		const amount_oracle = this.getLightningWalletBalanceOracle(amount);
		const utxos = this.getLightningWalletUtxos();
		return {
			type: 'bitcoin',
			unit: 'sat',
			amount: amount,
			amount_oracle: amount_oracle,
			utxos: utxos.length,
			utxo_sizes: utxos,
			error: this.errors_lightning().length > 0,
		};
	}

	private getHotBalancesTaprootAssets(): TableRow[] {
		if (!this.enabled_taproot_assets()) return [];
		if (this.errors_taproot_assets().length > 0) {
			return [
				{
					type: 'taproot_assets',
					unit: 'taproot_assets',
					amount: 0,
					decimal_display: 0,
					utxos: 0,
					utxo_sizes: [],
					error: true,
					asset_version: '',
					asset_type: '',
				},
			];
		}
		return this.getTaprootAssetsWalletBalance();
	}

	private getLightningWalletBalance(): number {
		if (!this.enabled_lightning()) return 0;
		if (this.errors_lightning().length > 0) return 0;
		return this.lightning_accounts()
			.flatMap((account) => account.addresses)
			.reduce((sum, address) => sum + address.balance, 0);
	}

	private getLightningWalletBalanceOracle(amount: number): number | null {
		if (!this.enabled_oracle()) return null;
		const oracle_price = this.bitcoin_oracle_price()?.price || null;
		return oracle_price ? oracleConvertToUSDCents(amount, oracle_price, 'sat') : null;
	}

	private getLightningWalletUtxos(): number[] {
		if (!this.enabled_lightning()) return [];
		if (this.errors_lightning().length > 0) return [];
		return this.lightning_accounts()
			.flatMap((account) => account.addresses)
			.filter((address) => address.balance > 0)
			.map((address) => address.balance);
	}

	private getTaprootAssetsWalletBalance(): TableRow[] {
		if (!this.enabled_taproot_assets()) return [];
		const grouped_assets = this.taproot_assets().assets.reduce(
			(acc, asset) => {
				const asset_key = asset.asset_group?.tweaked_group_key || asset.asset_genesis.asset_id;
				const amount = parseInt(asset.amount) / Math.pow(10, asset.decimal_display?.decimal_display || 0);
				if (!acc[asset_key]) {
					acc[asset_key] = {
						type: 'taproot_assets',
						unit: asset.asset_genesis.name,
						amount: 0,
						decimal_display: asset.decimal_display?.decimal_display,
						utxos: 0,
						utxo_sizes: [],
						group_key: asset.asset_group?.tweaked_group_key,
						error: false,
						asset_version: asset.version,
						asset_type: asset.asset_genesis.asset_type,
					};
				}
				acc[asset_key].amount += amount;
				acc[asset_key].utxos++;
				acc[asset_key].utxo_sizes.push(amount);
				return acc;
			},
			{} as Record<string, TableRow>,
		);
		return Object.values(grouped_assets);
	}

	/** Toggles the expanded state for a given unit row */
	public toggleExpanded(unit: string): void {
		this.expanded.update((state) => ({...state, [unit]: !state[unit]}));
	}
}

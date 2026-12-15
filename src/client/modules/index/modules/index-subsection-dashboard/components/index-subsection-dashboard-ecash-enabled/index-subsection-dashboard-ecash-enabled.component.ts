/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output, signal} from '@angular/core';
/* Application Dependencies */
import {BitcoinOraclePrice} from '@client/modules/bitcoin/classes/bitcoin-oracle-price.class';
import {DeviceType} from '@client/modules/layout/types/device.types';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {
	findEcashOrchardMint,
	getEcashPageUnit,
	isEcashBackupDue,
} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
import {EcashWalletIntent} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

@Component({
	selector: 'orc-index-subsection-dashboard-ecash-enabled',
	standalone: false,
	templateUrl: './index-subsection-dashboard-ecash-enabled.component.html',
	styleUrl: './index-subsection-dashboard-ecash-enabled.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndexSubsectionDashboardEcashEnabledComponent {
	public readonly balances = input.required<EcashBalance[]>();
	public readonly mints = input.required<EcashMint[]>();
	public readonly seed = input<EcashSeed | null>(null);
	public readonly loading_balances = input<boolean>(false);
	public readonly loading_mints = input<boolean>(false);
	public readonly loading_seed = input<boolean>(false);
	public readonly is_admin = input<boolean>(false);
	public readonly bitcoin_oracle_enabled = input<boolean>(false);
	public readonly bitcoin_oracle_price = input<BitcoinOraclePrice | null>(null);
	public readonly device_type = input<DeviceType>('desktop');

	/** Asks the wallet page to open what was picked, in the unit the balance shows */
	public readonly open = output<EcashWalletIntent>();

	/** The unit last picked on the balance */
	public readonly selected = signal<string | null>(null);

	/** The unit the balance shows, which the wallet opens in */
	public readonly unit = computed(() => getEcashPageUnit(this.balances(), this.selected()));

	/** Ecash is only issued from the Orchard mint, by an admin */
	public readonly orchard_mint = computed(() => findEcashOrchardMint(this.mints()));
	public readonly can_issue = computed(() => this.is_admin() && this.orchard_mint() !== null);
	public readonly issue_blocked = computed(() => this.orchard_mint()?.issue_blocked ?? null);

	/** Sending reads the balances and mints */
	public readonly can_send = computed(() => !this.loading_mints() && !this.loading_balances());

	public readonly backup_due = computed(() => !this.loading_seed() && isEcashBackupDue(this.seed(), this.balances()));

	/** Opens the wallet page on what was picked */
	public onOpen(open: EcashWalletIntent['open']): void {
		this.open.emit({open, unit: this.unit()});
	}
}

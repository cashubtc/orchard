/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {getEcashMintBalance} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';

/** One mint in the list: what it holds in the unit, or why it can't be picked */
type EcashMintPickerRow = {
	mint: EcashMint;
	balance: number;
	reason: string | null;
};

@Component({
	selector: 'orc-ecash-general-mint-picker',
	standalone: false,
	templateUrl: './ecash-general-mint-picker.component.html',
	styleUrl: './ecash-general-mint-picker.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralMintPickerComponent {
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();
	public readonly unit = input.required<string>();
	public readonly selected = input<string | null>(null);

	public readonly pick = output<EcashMint>();

	/** Each mint with its balance in the unit, disabled with the reason when it holds none of it or has no public URL to send from, those last */
	public readonly rows = computed((): EcashMintPickerRow[] => {
		const rows = this.mints().map((mint) => {
			const balance = getEcashMintBalance(this.balances(), mint.id, this.unit()) ?? 0;
			const reason = !mint.host ? 'No public URL' : balance === 0 ? 'No balance' : null;
			return {mint, balance, reason};
		});
		return [...rows.filter((row) => !row.reason), ...rows.filter((row) => row.reason)];
	});
}

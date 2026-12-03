/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
import {getEcashMintBalance} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
import {EcashMethod} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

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
	/** Set when receiving: mints are picked by whether they take the method in the unit, not by what they hold */
	public readonly method = input<EcashMethod | null>(null);

	public readonly pick = output<EcashMint>();

	/** Each mint with its balance in the unit, disabled with the reason when it can't be picked, those last */
	public readonly rows = computed((): EcashMintPickerRow[] => {
		const rows = this.mints().map((mint) => {
			const balance = getEcashMintBalance(this.balances(), mint.id, this.unit()) ?? 0;
			return {mint, balance, reason: this.getReason(mint, balance)};
		});
		return [...rows.filter((row) => !row.reason), ...rows.filter((row) => row.reason)];
	});

	/** Why a mint can't be picked: to receive, it doesn't take the method in the unit; to send, it has no public URL or holds none of the unit */
	private getReason(mint: EcashMint, balance: number): string | null {
		const method = this.method();
		if (method) return mint.getMintMethod(method, this.unit()) ? null : `No ${ECASH_METHOD_DISPLAY[method].label}`;
		if (!mint.host) return 'No public URL';
		return balance === 0 ? 'No balance' : null;
	}
}

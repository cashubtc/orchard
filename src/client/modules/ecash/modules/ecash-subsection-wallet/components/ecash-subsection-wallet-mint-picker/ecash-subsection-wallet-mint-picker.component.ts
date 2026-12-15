/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-subsection-wallet/constants/ecash-subsection-wallet.constants';
import {getEcashMintBalance} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {EcashMethod} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/** One mint in the list: what it holds in the unit, or why it can't be picked */
type EcashMintPickerRow = {
	mint: EcashMint;
	balance: number;
	reason: string | null;
};

@Component({
	selector: 'orc-ecash-subsection-wallet-mint-picker',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-mint-picker.component.html',
	styleUrl: './ecash-subsection-wallet-mint-picker.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMintPickerComponent {
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();
	public readonly unit = input.required<string>();
	public readonly selected = input<string | null>(null);
	/** Set when receiving: mints are picked by whether they take the method in the unit, not by what they hold */
	public readonly method = input<EcashMethod | null>(null);
	/** Set when paying: mints are picked by whether they pay out in the unit by one of the methods, and hold some */
	public readonly paying = input<EcashMethod[] | null>(null);

	public readonly pick = output<EcashMint>();

	/** Each mint with its balance in the unit, disabled with the reason when it can't be picked, those last */
	public readonly rows = computed((): EcashMintPickerRow[] => {
		const rows = this.mints().map((mint) => {
			const balance = getEcashMintBalance(this.balances(), mint.id, this.unit()) ?? 0;
			return {mint, balance, reason: this.getReason(mint, balance)};
		});
		return [...rows.filter((row) => !row.reason), ...rows.filter((row) => row.reason)];
	});

	/** Why a mint can't be picked: it doesn't take or pay the method in the unit, has no public URL for a token, or holds none of the unit */
	private getReason(mint: EcashMint, balance: number): string | null {
		const method = this.method();
		if (method) return mint.getMintMethod(method, this.unit()) ? null : `No ${ECASH_METHOD_DISPLAY[method].label}`;
		const paying = this.paying();
		if (paying && !paying.some((pay) => mint.getMeltMethod(pay, this.unit()))) {
			return `No ${paying.map((pay) => ECASH_METHOD_DISPLAY[pay].label).join(' or ')}`;
		}
		if (!paying && !mint.host) return 'No public URL';
		return balance === 0 ? 'No balance' : null;
	}
}

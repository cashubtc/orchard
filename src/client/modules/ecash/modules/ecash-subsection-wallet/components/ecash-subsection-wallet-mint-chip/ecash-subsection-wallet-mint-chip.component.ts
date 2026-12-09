/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';
/* Native Dependencies */
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMintStatusPill} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

@Component({
	selector: 'orc-ecash-subsection-wallet-mint-chip',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-mint-chip.component.html',
	styleUrl: './ecash-subsection-wallet-mint-chip.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMintChipComponent {
	public readonly mint = input.required<EcashMint>();
	public readonly status = input<EcashMintStatusPill | null>(null);
	public readonly balance = input<number | null>(null);
	public readonly unit = input<string>('sat');
	/** Opens a choice of mint from the chip, with room for an action such as Max beside it */
	public readonly selectable = input<boolean>(false);

	public readonly open = output<void>();
}

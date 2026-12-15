/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';

@Component({
	selector: 'orc-ecash-subsection-wallet-memo-toggle',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-memo-toggle.component.html',
	styleUrl: './ecash-subsection-wallet-memo-toggle.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMemoToggleComponent {
	public readonly open = input<boolean>(false);
	public readonly written = input<boolean>(false);

	public readonly toggle = output<void>();
}

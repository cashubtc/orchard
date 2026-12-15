/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';

@Component({
	selector: 'orc-ecash-subsection-wallet-max-button',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-max-button.component.html',
	styleUrl: './ecash-subsection-wallet-max-button.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMaxButtonComponent {
	/** The most is being found, so a spinner stands in for the label */
	public readonly busy = input<boolean>(false);
	public readonly disabled = input<boolean>(false);

	public readonly max = output<void>();
}

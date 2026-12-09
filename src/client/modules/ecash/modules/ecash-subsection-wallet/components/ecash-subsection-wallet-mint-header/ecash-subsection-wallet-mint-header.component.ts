/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input} from '@angular/core';

@Component({
	selector: 'orc-ecash-subsection-wallet-mint-header',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-mint-header.component.html',
	styleUrl: './ecash-subsection-wallet-mint-header.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMintHeaderComponent {
	public readonly name = input.required<string>();
	/** The mint's address; null when it has no public URL */
	public readonly subtitle = input.required<string | null>();
	public readonly icon_url = input<string | null>(null);
	public readonly is_orchard = input<boolean>(false);
	/** Whether the subtitle names the Orchard mint; the icon's ring marks it either way */
	public readonly orchard_label = input<boolean>(true);
	public readonly icon_height = input<string>('2.5rem');
	public readonly large = input<boolean>(false);
}

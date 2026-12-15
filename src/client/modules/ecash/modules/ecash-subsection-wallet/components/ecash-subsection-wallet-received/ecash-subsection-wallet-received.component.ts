/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
/* Native Dependencies */
import {EcashReceived} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

@Component({
	selector: 'orc-ecash-subsection-wallet-received',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-received.component.html',
	styleUrl: './ecash-subsection-wallet-received.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletReceivedComponent {
	public readonly received = input.required<EcashReceived>();
	public readonly mint_name = input.required<string>();
	public readonly balance = input<number | null>(null);

	/** Someone claimed part of the token before the reclaim took the rest */
	public readonly partial = computed(() => (this.received().reclaim?.claimed ?? 0) > 0);

	public readonly title = computed(() => {
		if (!this.received().reclaim) return 'Received';
		return this.partial() ? 'Partly reclaimed' : 'Reclaimed';
	});
}

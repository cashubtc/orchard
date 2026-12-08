/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
/* Native Dependencies */
import {EcashReceived} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

@Component({
	selector: 'orc-ecash-general-received',
	standalone: false,
	templateUrl: './ecash-general-received.component.html',
	styleUrl: './ecash-general-received.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralReceivedComponent {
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

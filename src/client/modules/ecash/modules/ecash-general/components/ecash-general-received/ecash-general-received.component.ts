/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
/* Native Dependencies */
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {WalletOperationState} from '@shared/generated.types';

@Component({
	selector: 'orc-ecash-general-received',
	standalone: false,
	templateUrl: './ecash-general-received.component.html',
	styleUrl: './ecash-general-received.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralReceivedComponent {
	public readonly operation = input.required<EcashOperation>();
	public readonly mint_name = input.required<string>();
	public readonly balance = input<number | null>(null);

	/** A sent token taken back, rather than ecash received */
	public readonly reclaimed = computed(() => this.operation().state === WalletOperationState.Reclaimed);

	/** Someone claimed part of the token before the reclaim took the rest */
	public readonly partial = computed(() => (this.operation().claimed ?? 0) > 0);

	public readonly title = computed(() => {
		if (!this.reclaimed()) return 'Received';
		return this.partial() ? 'Partly reclaimed' : 'Reclaimed';
	});

	/** What landed in the wallet: the receive, or what the reclaim took back */
	public readonly landed = computed(() => (this.reclaimed() ? this.operation().reclaimed : this.operation().amount));
}

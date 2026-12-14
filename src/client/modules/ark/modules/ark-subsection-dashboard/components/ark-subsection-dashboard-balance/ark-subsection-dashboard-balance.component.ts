/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
/* Native Dependencies */
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';

/** One line of the pending breakdown */
type ArkPendingLine = {
	label: string;
	amount: number;
};

@Component({
	selector: 'orc-ark-subsection-dashboard-balance',
	standalone: false,
	templateUrl: './ark-subsection-dashboard-balance.component.html',
	styleUrl: './ark-subsection-dashboard-balance.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardBalanceComponent {
	public readonly balance = input.required<ArkBalance | null>();
	public readonly loading = input.required<boolean>();

	/** The pending amounts that hold anything, so an idle wallet shows a single quiet line */
	public readonly pending_lines = computed((): ArkPendingLine[] => {
		const balance = this.balance();
		if (!balance) return [];
		return [
			{label: 'Lightning receive to claim', amount: balance.claimable_lightning_receive_sat},
			{label: 'Lightning send in flight', amount: balance.pending_lightning_send_sat},
			{label: 'In a round', amount: balance.pending_in_round_sat},
			{label: 'Boarding', amount: balance.pending_board_sat},
			{label: 'Exiting', amount: balance.pending_exit_sat},
		].filter((line) => line.amount > 0);
	});
}

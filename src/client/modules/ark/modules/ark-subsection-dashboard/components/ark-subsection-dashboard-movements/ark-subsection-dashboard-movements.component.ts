/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
/* Application Dependencies */
import {DeviceType} from '@client/modules/layout/types/device.types';
/* Native Dependencies */
import {ArkMovement} from '@client/modules/ark/classes/ark-movement.class';

/** A movement as the table shows it */
type ArkMovementRow = {
	id: number;
	created_at: number;
	label: string;
	/** Absolute change to the off-chain balance; the direction is in `incoming` */
	amount: number;
	incoming: boolean;
	fee: number;
	status: string;
	status_class: string;
};

/** Label colors by movement status */
const STATUS_CLASSES: Readonly<Record<string, string>> = {
	successful: 'label-success',
	pending: 'label-intermediate',
	failed: 'label-error',
	canceled: 'label-default',
};

@Component({
	selector: 'orc-ark-subsection-dashboard-movements',
	standalone: false,
	templateUrl: './ark-subsection-dashboard-movements.component.html',
	styleUrl: './ark-subsection-dashboard-movements.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardMovementsComponent {
	public readonly movements = input.required<ArkMovement[]>();
	public readonly loading = input.required<boolean>();
	public readonly include_refresh = input.required<boolean>();
	public readonly device_type = input.required<DeviceType>();

	public readonly include_refresh_change = output<boolean>();

	public readonly displayed_columns = computed(() => {
		if (this.device_type() === 'mobile') return ['type', 'amount'];
		return ['time', 'type', 'amount', 'fee', 'status'];
	});

	/** The movements newest first, with the balance change split into amount and direction */
	public readonly rows = computed((): ArkMovementRow[] =>
		[...this.movements()]
			.sort((a, b) => b.created_at - a.created_at)
			.map((movement) => ({
				id: movement.id,
				created_at: movement.created_at,
				label: movement.label,
				amount: Math.abs(movement.effective_balance_sat),
				incoming: movement.effective_balance_sat > 0,
				fee: movement.offchain_fee_sat,
				status: movement.status,
				status_class: STATUS_CLASSES[movement.status] ?? 'label-default',
			})),
	);
}

/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
/* Application Dependencies */
import {DeviceType} from '@client/modules/layout/types/device.types';
/* Native Dependencies */
import {ArkVtxo} from '@client/modules/ark/classes/ark-vtxo.class';

@Component({
	selector: 'orc-ark-subsection-dashboard-vtxos',
	standalone: false,
	templateUrl: './ark-subsection-dashboard-vtxos.component.html',
	styleUrl: './ark-subsection-dashboard-vtxos.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardVtxosComponent {
	public readonly vtxos = input.required<ArkVtxo[]>();
	public readonly loading = input.required<boolean>();
	public readonly device_type = input.required<DeviceType>();

	public readonly displayed_columns = computed(() => {
		if (this.device_type() === 'mobile') return ['amount', 'expiry_height', 'state'];
		return ['id', 'amount', 'expiry_height', 'exit_depth', 'state'];
	});

	/** The VTXOs, soonest expiry first, as that is the order they need refreshing in */
	public readonly rows = computed(() => [...this.vtxos()].sort((a, b) => a.expiry_height - b.expiry_height));
}

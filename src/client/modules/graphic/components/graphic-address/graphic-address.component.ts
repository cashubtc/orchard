/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';

/** Groups of four, as wallets show addresses for checking by eye */
const ADDRESS_GROUPS = /.{1,4}/g;

@Component({
	selector: 'orc-graphic-address',
	standalone: false,
	templateUrl: './graphic-address.component.html',
	styleUrl: './graphic-address.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphicAddressComponent {
	public readonly address = input.required<string>();

	/** The address in groups that alternate colours, so it can be checked against another copy */
	public readonly groups = computed(() => this.address().match(ADDRESS_GROUPS) ?? []);
}

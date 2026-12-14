/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input} from '@angular/core';
/* Native Dependencies */
import {ArkInfo} from '@client/modules/ark/classes/ark-info.class';

@Component({
	selector: 'orc-ark-subsection-dashboard-info',
	standalone: false,
	templateUrl: './ark-subsection-dashboard-info.component.html',
	styleUrl: './ark-subsection-dashboard-info.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardInfoComponent {
	public readonly info = input.required<ArkInfo | null>();
	public readonly loading = input.required<boolean>();
}

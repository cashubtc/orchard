/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
/* Application Dependencies */
import type {OrchardError} from '@client/modules/error/types/error.types';

@Component({
	selector: 'orc-bitcoin-subsection-disabled',
	standalone: false,
	templateUrl: './bitcoin-subsection-disabled.component.html',
	styleUrl: './bitcoin-subsection-disabled.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BitcoinSubsectionDisabledComponent {
	private readonly route = inject(ActivatedRoute);

	public readonly docs_link = 'https://docs.orchard.space/install/configuration/#bitcoin'; // Official Bitcoin configuration docs URL.
	public readonly service_error: OrchardError | null = this.route.snapshot.data['service_error'];
}

/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
/* Application Dependencies */
import type {OrchardError} from '@client/modules/error/types/error.types';

@Component({
	selector: 'orc-mint-subsection-disabled',
	standalone: false,
	templateUrl: './mint-subsection-disabled.component.html',
	styleUrl: './mint-subsection-disabled.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MintSubsectionDisabledComponent {
	private readonly route = inject(ActivatedRoute);

	public readonly docs_link = 'https://docs.orchard.space/install/configuration/#cashu-mint'; // Official Cashu Mint configuration docs URL.
	public readonly service_error: OrchardError | null = this.route.snapshot.data['service_error'];
}

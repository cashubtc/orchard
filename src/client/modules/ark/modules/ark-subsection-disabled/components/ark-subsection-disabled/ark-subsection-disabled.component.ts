/* Core Dependencies */
import {ChangeDetectionStrategy, Component} from '@angular/core';

@Component({
	selector: 'orc-ark-subsection-disabled',
	standalone: false,
	templateUrl: './ark-subsection-disabled.component.html',
	styleUrl: './ark-subsection-disabled.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDisabledComponent {
	public readonly docs_link = 'https://docs.orchard.space/install/configuration/'; // Official Orchard configuration docs URL.
}

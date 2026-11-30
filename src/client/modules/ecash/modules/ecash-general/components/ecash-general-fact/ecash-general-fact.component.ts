/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input} from '@angular/core';

@Component({
	selector: 'orc-ecash-general-fact',
	standalone: false,
	templateUrl: './ecash-general-fact.component.html',
	styleUrl: './ecash-general-fact.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralFactComponent {
	public readonly label = input.required<string>();
	public readonly tag = input<string | null>(null);
	public readonly warn = input<boolean>(false);
}

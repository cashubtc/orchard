/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input} from '@angular/core';

@Component({
	selector: 'orc-ecash-general-fact',
	standalone: false,
	templateUrl: './ecash-general-fact.component.html',
	styleUrl: './ecash-general-fact.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		'[class.ecash-fact-wrap]': 'wrap()',
		'[class.ecash-fact-stacked]': 'stacked()',
	},
})
export class EcashGeneralFactComponent {
	public readonly label = input.required<string>();
	public readonly tag = input<string | null>(null);
	public readonly warn = input<boolean>(false);
	/** The value runs onto more lines rather than being cut short */
	public readonly wrap = input<boolean>(false);
	/** The label sits above a full-width value, for narrow screens */
	public readonly stacked = input<boolean>(false);
}

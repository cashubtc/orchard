/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input} from '@angular/core';

@Component({
	selector: 'orc-cashu-note',
	standalone: false,
	templateUrl: './cashu-note.component.html',
	styleUrl: './cashu-note.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashuNoteComponent {
	public amount = input.required<number>();
	public unit = input.required<string>();
	public quantity = input<number>();
}

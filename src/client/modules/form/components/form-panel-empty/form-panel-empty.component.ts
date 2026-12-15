/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject, input} from '@angular/core';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';

@Component({
	selector: 'orc-form-panel-empty',
	standalone: false,
	templateUrl: './form-panel-empty.component.html',
	styleUrl: './form-panel-empty.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		'[class.sheet]': 'sheet',
	},
})
export class FormPanelEmptyComponent {
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly icon = input.required<string>();
	public readonly heading = input.required<string>();
}

/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';

@Component({
	selector: 'orc-form-panel-picker-option',
	standalone: false,
	templateUrl: './form-panel-picker-option.component.html',
	styleUrl: './form-panel-picker-option.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-row',
	},
})
export class FormPanelPickerOptionComponent {
	public readonly selected = input<boolean>(false);
	public readonly disabled = input<boolean>(false);

	public readonly pick = output<void>();

	/** Picks the row, unless it can't be used */
	public onPick(): void {
		if (!this.disabled()) this.pick.emit();
	}
}

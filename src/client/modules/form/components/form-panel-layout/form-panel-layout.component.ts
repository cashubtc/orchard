/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject, input, output} from '@angular/core';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Native Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';

@Component({
	selector: 'orc-form-panel-layout',
	standalone: false,
	templateUrl: './form-panel-layout.component.html',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormPanelLayoutComponent {
	private readonly panelRef = inject(FormPanelRef);

	/** The host opened this panel as a bottom sheet */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly title = input.required<string>();
	public readonly can_back = input<boolean>(false);
	public readonly footer = input<boolean>(true);

	public readonly back = output<void>();

	/** Closes the panel, handing back any result set earlier */
	public onClose(): void {
		this.panelRef.close();
	}
}

/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output, signal} from '@angular/core';
/* Application Dependencies */
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';

@Component({
	selector: 'orc-ecash-subsection-wallet-unit-picker',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-unit-picker.component.html',
	styleUrl: './ecash-subsection-wallet-unit-picker.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletUnitPickerComponent {
	public readonly chips = input.required<CashuUnitChip[]>();
	public readonly selected = input.required<string>();
	public readonly title = input<string>('Unit');
	public readonly caption = input<string | null>(null);
	public readonly disabled = input<boolean>(false);

	public readonly select = output<string>();

	public readonly is_open = signal<boolean>(false);

	/* *******************************************************
		Actions Up
	******************************************************** */

	/** Opens the unit list */
	public onOpen(): void {
		this.is_open.set(true);
	}

	/** Picks a unit and closes the list */
	public onPick(unit: string): void {
		this.select.emit(unit);
		this.is_open.set(false);
	}
}

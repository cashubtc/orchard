/* Core Dependencies */
import {ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, viewChild} from '@angular/core';
import {FormControl} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';

@Component({
	selector: 'orc-ecash-subsection-wallet-memo-field',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-memo-field.component.html',
	styleUrl: './ecash-subsection-wallet-memo-field.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMemoFieldComponent {
	/** A bottom sheet has no room for the help */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly control = input.required<FormControl<string | null>>();
	public readonly label = input<string>('Memo');
	public readonly help = input<string | null>(null);

	public readonly focused = signal<boolean>(false);
	public readonly helping = signal<boolean>(false);

	private readonly textarea = viewChild<ElementRef<HTMLTextAreaElement>>('memo_input');

	/** Puts the caret in the memo */
	public focus(): void {
		this.textarea()?.nativeElement.focus();
	}

	/** Clears the memo back to where it started */
	public onCancel(event: Event): void {
		event.preventDefault();
		this.control().reset();
	}
}

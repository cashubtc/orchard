/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';

@Component({
	selector: 'orc-ecash-subsection-wallet-scan',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-scan.component.html',
	styleUrl: './ecash-subsection-wallet-scan.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletScanComponent {
	/** What to point the camera at */
	public readonly hint = input.required<string>();

	/** The text of a code read, or pasted instead */
	public readonly scanned = output<string>();
	public readonly back = output<void>();

	/** Pastes instead, read in the tap since browsers share the clipboard only then; where they won't, back to the field to paste by hand */
	public onPaste(): void {
		if (typeof navigator.clipboard?.readText !== 'function') return this.back.emit();
		navigator.clipboard.readText().then(
			(text) => this.scanned.emit(text),
			() => this.back.emit(),
		);
	}
}

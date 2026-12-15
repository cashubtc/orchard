/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	ElementRef,
	afterRenderEffect,
	computed,
	inject,
	input,
	output,
	signal,
	viewChild,
} from '@angular/core';
import {toObservable, toSignal} from '@angular/core/rxjs-interop';
import {FormControl} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {ErrorStateMatcher} from '@angular/material/core';
import {startWith, switchMap} from 'rxjs';
/* Application Dependencies */
import {ScanService} from '@client/modules/scan/services/scan/scan.service';

/** Rows the field grows to before the text scrolls inside it, more on phones */
const MAX_ROWS = 4;
const MAX_ROWS_SHEET = 5;

@Component({
	selector: 'orc-ecash-subsection-wallet-payment-input',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-payment-input.component.html',
	styleUrl: './ecash-subsection-wallet-payment-input.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletPaymentInputComponent {
	private readonly scanService = inject(ScanService);

	/** The browser shares the clipboard only in secure contexts */
	public readonly can_paste: boolean = typeof navigator.clipboard?.readText === 'function';
	/** The field shows red whenever it's given an error, whether or not the control holds one */
	public readonly error_state: ErrorStateMatcher = {isErrorState: (): boolean => this.error() !== null};

	public readonly control = input.required<FormControl<string>>();
	public readonly label = input.required<string>();
	public readonly placeholder = input<string>('');
	public readonly error = input<string | null>(null);
	/** One unbroken line, for screens with more to fit below; the whole string stays in the field */
	public readonly compact = input<boolean>(false);

	/** Asks to scan a code into the field */
	public readonly scan = output<void>();

	public readonly focused = signal<boolean>(false);
	/** Phones scan into the field, where the browser has a camera to scan with */
	public readonly can_scan = signal<boolean>(false);
	public readonly fade_top = signal<boolean>(false);
	public readonly fade_bottom = signal<boolean>(false);
	public readonly fade_start = signal<boolean>(false);
	public readonly fade_end = signal<boolean>(false);

	/** The field's text, live */
	public readonly value = toSignal(
		toObservable(this.control).pipe(switchMap((control) => control.valueChanges.pipe(startWith(control.value)))),
		{initialValue: ''},
	);

	public readonly max_rows = computed(() => (this.compact() ? 1 : this.sheet ? MAX_ROWS_SHEET : MAX_ROWS));

	private readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	private readonly text_area = viewChild.required<ElementRef<HTMLTextAreaElement>>('text_area');
	private readonly scan_button = viewChild('scan_button', {read: ElementRef<HTMLButtonElement>});

	constructor() {
		if (this.sheet) this.scanService.available().then((available) => this.can_scan.set(available));
		afterRenderEffect(() => {
			this.value();
			this.max_rows();
			this.measure();
		});
	}

	/* *******************************************************
		Field
	******************************************************** */

	/** Fades the edge the text runs past: the bottom while more is below, the top once scrolled down; on one line, the end and the start alike */
	public measure(): void {
		const {scrollTop, scrollHeight, clientHeight, scrollLeft, scrollWidth, clientWidth} = this.text_area().nativeElement;
		this.fade_top.set(scrollTop > 0);
		this.fade_bottom.set(scrollTop + clientHeight < scrollHeight - 1);
		this.fade_start.set(scrollLeft > 0);
		this.fade_end.set(scrollLeft + clientWidth < scrollWidth - 1);
	}

	/** Leaving the field shows the string from its start again */
	public onBlur(): void {
		this.focused.set(false);
		const text_area = this.text_area().nativeElement;
		text_area.scrollTop = 0;
		text_area.scrollLeft = 0;
		this.measure();
	}

	/** Payment strings are one line, so Enter adds no break */
	public onEnter(event: Event): void {
		event.preventDefault();
	}

	/** Focuses the field without scrolling the page to it */
	public focus(): void {
		this.text_area().nativeElement.focus({preventScroll: true});
	}

	/** Focuses the scan button again as the camera closes, without popping a phone's keyboard */
	public focusScan(): void {
		this.scan_button()?.nativeElement.focus({preventScroll: true});
	}

	/* *******************************************************
		Actions
	******************************************************** */

	/** Pastes the clipboard into the field; where the browser won't share it, the field takes focus for a manual paste */
	public onPaste(): void {
		navigator.clipboard.readText().then(
			(text) => this.control().setValue(text),
			() => this.focus(),
		);
	}

	/** Clears the field back to where it started */
	public onCancel(event: Event): void {
		event.preventDefault();
		this.control().reset();
		this.focus();
	}
}

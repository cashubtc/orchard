/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	Injector,
	afterNextRender,
	computed,
	inject,
	input,
	output,
	signal,
	viewChild,
} from '@angular/core';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Application Dependencies */
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import {fromDisplayAmount} from '@client/modules/local/helpers/unit.helpers';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-subsection-wallet/constants/ecash-subsection-wallet.constants';
import {EcashAmountLimits, EcashMethod} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
import {EcashSubsectionWalletMemoFieldComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-memo-field/ecash-subsection-wallet-memo-field.component';

@Component({
	selector: 'orc-ecash-subsection-wallet-offer-new',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-offer-new.component.html',
	styleUrl: './ecash-subsection-wallet-offer-new.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletOfferNewComponent {
	private readonly ecashService = inject(EcashService);
	private readonly motion = inject(FormPanelMotionService);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	/** In a bottom sheet the keypad enters a fixed amount */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;
	public readonly form = new FormGroup({
		amount: new FormControl<number | null>(null),
		description: new FormControl<string>('', {nonNullable: true}),
	});

	public readonly method = input.required<EcashMethod>();
	public readonly mint = input.required<EcashMint>();
	public readonly unit = input.required<string>();

	public readonly back = output<void>();
	public readonly created = output<EcashMintQuote>();

	/** Every payment must be the amount entered; otherwise payers choose how much */
	public readonly fixed = signal<boolean>(false);
	public readonly creating = signal<boolean>(false);
	public readonly failure = signal<string | null>(null);
	public readonly memo_open = signal<boolean>(false);
	public readonly amount = toSignal(this.form.controls.amount.valueChanges, {initialValue: null});
	public readonly amount_status = toSignal(this.form.controls.amount.statusChanges, {initialValue: 'VALID'});

	/** What payers pay to, in a sentence */
	public readonly noun = computed(() => ECASH_METHOD_DISPLAY[this.method()].title.toLowerCase());

	/** The mint's own limits for the method in the unit, in base units */
	public readonly limits = computed((): EcashAmountLimits => {
		const method = this.mint().getMintMethod(this.method(), this.unit());
		return {min: method?.min_amount ?? null, max: method?.max_amount ?? null};
	});

	/** The mint puts a description on what it hands out, so payers see one */
	public readonly describes = computed(() => this.mint().describesMintQuote(this.method(), this.unit()));

	public readonly can_create = computed(
		() => !this.creating() && (!this.fixed() || ((this.amount() ?? 0) > 0 && this.amount_status() === 'VALID')),
	);

	private readonly memo_field = viewChild(EcashSubsectionWalletMemoFieldComponent);

	/** Editing the amount clears a refusal */
	constructor() {
		this.form.controls.amount.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.failure.set(null));
	}

	/* *******************************************************
		Terms
	******************************************************** */

	/** Switches between a fixed amount and payers choosing, unless it's being made */
	public onFixed(fixed: boolean): void {
		if (this.creating()) return;
		this.motion.go('inplace', () => this.fixed.set(fixed));
	}

	/** Opens the description the sheet keeps folded, focused and in place of the keypad, or folds it again; a written one is kept */
	public onToggleMemo(): void {
		this.memo_open.update((open) => !open);
		if (this.memo_open()) afterNextRender(() => this.memo_field()?.focus(), {injector: this.injector});
	}

	/* *******************************************************
		Create
	******************************************************** */

	/** Asks the mint for one on these terms and hands it on; a refusal stays on the form in the server's or the mint's own words */
	public onCreate(): void {
		if (!this.can_create()) return;
		const amount = this.fixed() ? fromDisplayAmount(this.unit(), this.amount() ?? 0) : null;
		const description = (this.describes() && this.form.controls.description.value.trim()) || null;
		this.motion.go('inplace', () => this.creating.set(true));
		this.failure.set(null);
		this.ecashService
			.newMintQuote({mint_id: this.mint().id, method: this.method(), unit: this.unit(), amount, description})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (quote) => this.created.emit(quote),
				error: (error: unknown) => {
					this.motion.go('inplace', () => this.creating.set(false));
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}
}

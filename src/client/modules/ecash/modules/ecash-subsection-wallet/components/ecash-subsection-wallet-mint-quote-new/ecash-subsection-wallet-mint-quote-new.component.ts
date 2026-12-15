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
	linkedSignal,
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
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {getEcashMintBalance} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {
	EcashAmountLimits,
	EcashMethod,
	EcashReceiveTarget,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
import {EcashSubsectionWalletMemoFieldComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-memo-field/ecash-subsection-wallet-memo-field.component';

@Component({
	selector: 'orc-ecash-subsection-wallet-mint-quote-new',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-mint-quote-new.component.html',
	styleUrl: './ecash-subsection-wallet-mint-quote-new.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashSubsectionWalletMintQuoteNewComponent {
	private readonly ecashService = inject(EcashService);
	private readonly motion = inject(FormPanelMotionService);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	/** In a bottom sheet the keypad enters the amount, and the unit sits under it */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;
	public readonly form = new FormGroup({
		amount: new FormControl<number | null>(null),
		description: new FormControl<string>('', {nonNullable: true}),
	});

	public readonly method = input.required<EcashMethod>();
	public readonly target = input.required<EcashReceiveTarget>();
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();

	public readonly methods = output<void>();
	public readonly quoted = output<EcashMintQuote>();

	public readonly mint = linkedSignal(() => this.target().mint);
	public readonly unit = linkedSignal(() => this.target().unit);
	public readonly picking = signal<boolean>(false);
	public readonly creating = signal<boolean>(false);
	public readonly failure = signal<string | null>(null);
	public readonly memo_open = signal<boolean>(false);
	public readonly amount = toSignal(this.form.controls.amount.valueChanges, {initialValue: null});
	public readonly amount_status = toSignal(this.form.controls.amount.statusChanges, {initialValue: 'VALID'});

	/** The units the mint takes the method in, with what it holds in each */
	public readonly chips = computed((): Required<CashuUnitChip>[] =>
		this.mint()
			.getMintUnits(this.method())
			.map((unit) => ({unit, amount: getEcashMintBalance(this.balances(), this.mint().id, unit) ?? 0})),
	);

	/** What the mint holds in the unit */
	public readonly balance = computed(() => getEcashMintBalance(this.balances(), this.mint().id, this.unit()));

	/** The mint's own limits for the method in the unit, in base units */
	public readonly limits = computed((): EcashAmountLimits => {
		const method = this.mint().getMintMethod(this.method(), this.unit());
		return {min: method?.min_amount ?? null, max: method?.max_amount ?? null};
	});

	/** The mint puts a description on what it hands out, so payers see one */
	public readonly describes = computed(() => this.mint().describesMintQuote(this.method(), this.unit()));

	/** The entered amount in the unit's base units, as the mint counts it */
	public readonly base_amount = computed(() => {
		const amount = this.amount();
		return amount === null ? null : fromDisplayAmount(this.unit(), amount);
	});

	public readonly can_create = computed(() => (this.amount() ?? 0) > 0 && this.amount_status() === 'VALID' && !this.creating());

	private readonly memo_field = viewChild(EcashSubsectionWalletMemoFieldComponent);

	/** Editing the amount clears a refusal */
	constructor() {
		this.form.controls.amount.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.failure.set(null));
	}

	/* *******************************************************
		Amount
	******************************************************** */

	/** Asks for the method list, unless an invoice is being made */
	public onMethods(): void {
		if (!this.creating()) this.methods.emit();
	}

	/** Opens the mint list, one level deeper, unless an invoice is being made */
	public onOpenMints(): void {
		if (this.creating()) return;
		this.motion.go('forward', () => this.picking.set(true));
	}

	/** Closes the mint list, back to the form */
	public onCloseMints(): void {
		this.motion.go('back', () => this.picking.set(false));
	}

	/** Receives at another mint taking the method in the unit, back on the form; the amount is checked against its limits */
	public onPickMint(mint: EcashMint): void {
		this.motion.go('back', () => {
			this.picking.set(false);
			this.mint.set(mint);
		});
	}

	/** Switches the unit, clearing an amount entered at the old unit's precision */
	public onUnit(unit: string): void {
		if (this.creating()) return;
		this.unit.set(unit);
		this.form.controls.amount.reset();
	}

	/** Opens the description the sheet keeps folded, focused and in place of the keypad, or folds it again; a written one is kept */
	public onToggleMemo(): void {
		this.memo_open.update((open) => !open);
		if (this.memo_open()) afterNextRender(() => this.memo_field()?.focus(), {injector: this.injector});
	}

	/* *******************************************************
		Create
	******************************************************** */

	/** Asks the mint for an invoice and hands it on; a refusal stays on the form in the server's or the mint's own words */
	public onCreate(): void {
		const amount = this.base_amount();
		if (!amount || !this.can_create()) return;
		this.motion.go('inplace', () => this.creating.set(true));
		this.failure.set(null);
		const description = (this.describes() && this.form.controls.description.value.trim()) || null;
		this.ecashService
			.newMintQuote({mint_id: this.mint().id, method: this.method(), unit: this.unit(), amount, description})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (quote) => {
					this.quoted.emit(quote);
					this.creating.set(false);
				},
				error: (error: unknown) => {
					this.motion.go('inplace', () => this.creating.set(false));
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}
}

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
import {DateTime} from 'luxon';
import {merge} from 'rxjs';
/* Application Dependencies */
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import {fromDisplayAmount, toDisplayAmount} from '@client/modules/local/helpers/unit.helpers';
import {parsePayment} from '@client/modules/payment/helpers/payment.helpers';
import type {PaymentDecoded} from '@client/modules/payment/types/payment.types';
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {
	findEcashToken,
	getEcashRequestPrice,
	pickEcashSendOption,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-send.helpers';
import type {EcashSendPick} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet-send.types';
import {EcashPayMethod} from '@client/modules/ecash/modules/ecash-subsection-wallet/classes/ecash-pay-method.class';
import {EcashSubsectionWalletPaymentInputComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-payment-input/ecash-subsection-wallet-payment-input.component';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-subsection-wallet/constants/ecash-subsection-wallet.constants';
import {
	getEcashMintBalance,
	getEcashMintUnitChips,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {
	EcashAmountLimits,
	EcashMethod,
	EcashSendSource,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/** A quote under review, with the reading it pays */
type EcashPayReview = {quote: EcashMeltQuote; option: PaymentDecoded};

/** A quote kept on coming back from its review, with the mint and unit it was asked for */
type EcashPayParked = EcashPayReview & {mint_id: string; unit: string};

@Component({
	selector: 'orc-ecash-subsection-wallet-pay-to',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-pay-to.component.html',
	styleUrl: './ecash-subsection-wallet-pay-to.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashSubsectionWalletPayToComponent {
	private readonly ecashService = inject(EcashService);
	private readonly motion = inject(FormPanelMotionService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly injector = inject(Injector);

	public readonly form = new FormGroup({
		request: new FormControl<string>('', {nonNullable: true}),
		amount: new FormControl<number | null>(null),
	});
	/** In a bottom sheet the units sit behind a pill, and the keypad enters an amount with Max under it; in a side panel the units show as chips and Max sits on the mint */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly method = input.required<EcashMethod>();
	/** The methods it pays by: the one picked, or each one auto detects */
	public readonly kinds = input.required<EcashMethod[]>();
	public readonly start = input.required<EcashSendSource>();
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();

	public readonly methods = output<void>();
	/** A pasted ecash token, which belongs in Receive */
	public readonly receive = output<string>();
	/** The wallet's ecash moved: a payment started, or ended paid or failed */
	public readonly moved = output<EcashOperation>();

	public readonly mint = linkedSignal(() => this.start().mint);
	public readonly unit = linkedSignal(() => this.start().unit);
	public readonly picking = signal<boolean>(false);
	public readonly quoting = signal<boolean>(false);
	public readonly maxing = signal<boolean>(false);
	/** Why the mint wouldn't quote it, in its own words */
	public readonly failure = signal<string | null>(null);
	/** The quote under review, one level deeper */
	public readonly review = signal<EcashPayReview | null>(null);
	/** The camera is open over the form, one level deeper */
	public readonly scanning = signal<boolean>(false);
	public readonly text = toSignal(this.form.controls.request.valueChanges, {initialValue: ''});
	public readonly amount = toSignal(this.form.controls.amount.valueChanges, {initialValue: null});
	public readonly amount_status = toSignal(this.form.controls.amount.statusChanges, {initialValue: 'VALID'});

	public readonly token = computed(() => findEcashToken(this.text()));

	/** What was pasted read as something to pay, or why it can't be paid; null while empty or a token */
	public readonly pick = computed((): EcashSendPick | null => {
		const text = this.text().trim();
		if (text === '' || this.token()) return null;
		const picked = this.method() === 'auto' ? null : this.method();
		return pickEcashSendOption(parsePayment(text), this.mint(), this.unit(), DateTime.now().toUnixInteger(), this.kinds(), picked);
	});

	/** The method what was pasted reads as */
	public readonly detected = computed(() => this.pick()?.option?.kind ?? null);

	public readonly display = computed(() => ECASH_METHOD_DISPLAY[this.detected() ?? this.method()]);

	public readonly label = computed(() => this.display().request_title ?? 'Pay to');

	public readonly placeholder = computed(() => (this.method() === 'auto' ? 'Invoice, offer or address' : this.display().title));

	/** The amount or price and the description what was pasted carries, for the line under the field */
	public readonly summary = computed(() => {
		const option = this.pick()?.option;
		return option ? {price: getEcashRequestPrice(option), description: option.description} : null;
	});

	/** What was pasted leaves the amount to the payer, so it's entered under the field */
	public readonly types_amount = computed(() => {
		const option = this.pick()?.option;
		return !!option && EcashPayMethod.of(option.kind).typesAmount(option, this.unit());
	});

	/** The unit the amount is typed in, as the method takes it */
	public readonly entry_unit = computed(() => this.entryUnitFor(this.unit()));

	/** The mint's own limits, where the method holds the typed amount to them */
	public readonly limits = computed((): EcashAmountLimits => {
		const option = this.pick()?.option;
		return option ? EcashPayMethod.of(option.kind).limits(this.mint(), option, this.unit()) : {min: null, max: null};
	});

	/** What the mint is asked for, in the method's own terms: the amount typed, or what the request sets */
	public readonly ask = computed(() => {
		const option = this.pick()?.option;
		if (!option) return null;
		const amount = this.amount();
		const typed = amount === null ? null : fromDisplayAmount(this.entry_unit(), amount);
		return EcashPayMethod.of(option.kind).ask(option, this.unit(), typed);
	});

	/** The methods it may pay by: the one detected, or each it pays by before one is */
	public readonly pay_methods = computed((): EcashMethod[] => {
		const detected = this.detected();
		return detected ? [detected] : this.kinds();
	});

	/** The units the wallet holds at the mint that the mint pays out in by those methods */
	public readonly chips = computed((): CashuUnitChip[] =>
		getEcashMintUnitChips(this.balances(), this.mint().id).filter((chip) =>
			this.pay_methods().some((method) => this.mint().getMeltMethod(method, chip.unit)),
		),
	);

	/** In a bottom sheet the units sit behind a pill beside the method, moving the mint to a row of its own */
	public readonly unit_pill = computed(() => this.sheet && this.chips().length > 1);

	public readonly balance = computed(() => getEcashMintBalance(this.balances(), this.mint().id, this.unit()));

	/** A quote is being made, for review or for Max, so the form holds still */
	public readonly busy = computed(() => this.quoting() || this.maxing());

	/** A reading to pay, with a whole amount the mint's limits allow when it sets none, and no quote being made */
	public readonly can_review = computed(() => {
		if (!this.pick()?.option || this.busy()) return false;
		return !this.types_amount() || (!!this.ask() && this.amount_status() === 'VALID');
	});

	/** The last quote reviewed or found by Max, offered again while it's for the same request, amount, mint and unit and still open */
	private parked: EcashPayParked | null = null;

	private readonly payment_input = viewChild(EcashSubsectionWalletPaymentInputComponent);

	/** Editing the field or the amount clears a refusal; an amount belongs to what was pasted, so editing the field clears it too */
	constructor() {
		merge(this.form.controls.request.valueChanges, this.form.controls.amount.valueChanges)
			.pipe(takeUntilDestroyed())
			.subscribe(() => this.failure.set(null));
		this.form.controls.request.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.form.controls.amount.reset());
	}

	/* *******************************************************
		Pay to
	******************************************************** */

	/** Asks for the method list, unless a quote is being made */
	public onMethods(): void {
		if (!this.busy()) this.methods.emit();
	}

	/** Fills in the most the mint can pay the request, its fee left aside, keeping the quote for review; an answer for a mint or unit since left is dropped */
	public onMax(): void {
		const option = this.pick()?.option;
		if (!option || this.busy()) return;
		const method = EcashPayMethod.of(option.kind);
		this.maxing.set(true);
		this.failure.set(null);
		const mint_id = this.mint().id;
		const unit = this.unit();
		this.ecashService
			.newMeltQuote({mint_id, method: option.kind, unit, request: option.request, max: true})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (quote) => {
					this.maxing.set(false);
					const amount = method.typed(quote, unit);
					if (this.mint().id !== mint_id || this.unit() !== unit || amount === null) return;
					this.form.controls.amount.markAsDirty();
					this.form.controls.amount.setValue(toDisplayAmount(this.entry_unit(), amount));
					this.parked = {quote, option, mint_id, unit};
				},
				error: (error: unknown) => {
					this.maxing.set(false);
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}

	/* *******************************************************
		Scan
	******************************************************** */

	/** Opens the camera over the form, unless a quote is being made */
	public onScan(): void {
		if (!this.busy()) this.motion.go('forward', () => this.scanning.set(true));
	}

	/** Closes the camera, back to the form as it was, focus on the scan button that opened it */
	public onScanBack(): void {
		this.motion.go('back', () => this.scanning.set(false));
		afterNextRender(() => this.payment_input()?.focusScan(), {injector: this.injector});
	}

	/** Fills the field with what was scanned, back on the form, where it's read as if pasted */
	public onScanned(text: string): void {
		this.onScanBack();
		this.form.controls.request.setValue(text);
	}

	/* *******************************************************
		Mint and unit
	******************************************************** */

	/** Opens the mint list, one level deeper, unless a quote is being made */
	public onOpenMints(): void {
		if (this.busy()) return;
		this.motion.go('forward', () => this.picking.set(true));
	}

	/** Closes the mint list, back to the form */
	public onCloseMints(): void {
		this.motion.go('back', () => this.picking.set(false));
	}

	/** Pays from another mint, back on the form */
	public onPickMint(mint: EcashMint): void {
		this.motion.go('back', () => {
			this.picking.set(false);
			this.mint.set(mint);
		});
	}

	/** Pays in another unit the mint holds, clearing an amount typed in a unit that changes with it */
	public onUnit(unit: string): void {
		if (this.busy()) return;
		if (this.entryUnitFor(unit) !== this.entry_unit()) this.form.controls.amount.reset();
		this.unit.set(unit);
	}

	/** The unit an amount is typed in paying from a unit, as what was pasted is paid */
	private entryUnitFor(unit: string): string {
		const option = this.pick()?.option;
		return option ? EcashPayMethod.of(option.kind).entryUnit(unit) : unit;
	}

	/* *******************************************************
		Review
	******************************************************** */

	/** Asks the mint for a quote, or offers the parked one again, and reviews it one level deeper; a refusal stays on the form in the server's or the mint's own words */
	public onReview(): void {
		const option = this.pick()?.option;
		if (!option || !this.can_review()) return;
		const method = EcashPayMethod.of(option.kind);
		const ask = this.ask();
		const parked = this.findParked(option, method, ask);
		if (parked) return this.motion.go('forward', () => this.review.set({quote: parked.quote, option}));
		const mint_id = this.mint().id;
		const unit = this.unit();
		this.motion.go('inplace', () => this.quoting.set(true));
		this.failure.set(null);
		this.ecashService
			.newMeltQuote({mint_id, method: option.kind, unit, request: option.request, ...method.args(ask)})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (quote) =>
					this.motion.go('forward', () => {
						this.quoting.set(false);
						this.parked = {quote, option, mint_id, unit};
						this.review.set({quote, option});
					}),
				error: (error: unknown) => {
					this.motion.go('inplace', () => this.quoting.set(false));
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}

	/** Leaves the review for the form, which kept what was pasted */
	public onReviewBack(): void {
		this.motion.go('back', () => this.review.set(null));
	}

	/** Leaves the review for the mint list, to pay from a mint holding enough */
	public onChange(): void {
		this.motion.go('back', () => {
			this.review.set(null);
			this.picking.set(true);
		});
	}

	/** Hands on a payment that started or ended; its quote is spent, so it's never offered again */
	public onMoved(operation: EcashOperation): void {
		this.parked = null;
		this.moved.emit(operation);
	}

	/** The parked quote, while it's for the same request, amount, mint and unit and the mint hasn't expired it */
	private findParked(option: PaymentDecoded, method: EcashPayMethod, ask: number | null): EcashPayParked | null {
		const parked = this.parked;
		const same =
			parked?.option.request === option.request &&
			method.asked(parked.quote) === ask &&
			parked.mint_id === this.mint().id &&
			parked.unit === this.unit();
		const expiry = parked?.quote.expiry ?? null;
		return same && expiry !== null && expiry > DateTime.now().toUnixInteger() ? parked : null;
	}
}

/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal} from '@angular/core';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {DateTime} from 'luxon';
/* Application Dependencies */
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import {parsePayment} from '@client/modules/payment/helpers/payment.helpers';
import type {PaymentDecoded, PaymentOption} from '@client/modules/payment/types/payment.types';
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {findEcashToken, getEcashRequestAmount, pickEcashSendOption} from '@client/modules/ecash/helpers/ecash-send.helpers';
import type {EcashSendPick} from '@client/modules/ecash/types/ecash-send.types';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
import {getEcashMintBalance, getEcashMintUnitChips} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
import {EcashMethod, EcashSendSource} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

/** A quote under review, with the reading it pays */
type EcashPayReview = {quote: EcashMeltQuote; option: PaymentDecoded};

/** A quote kept on coming back from its review, with the mint and unit it was asked for */
type EcashPayParked = EcashPayReview & {mint_id: string; unit: string};

@Component({
	selector: 'orc-ecash-general-pay-to',
	standalone: false,
	templateUrl: './ecash-general-pay-to.component.html',
	styleUrl: './ecash-general-pay-to.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashGeneralPayToComponent {
	private readonly ecashService = inject(EcashService);
	private readonly motion = inject(FormPanelMotionService);
	private readonly destroyRef = inject(DestroyRef);

	public readonly form = new FormGroup({
		request: new FormControl<string>('', {nonNullable: true}),
	});
	/** In a bottom sheet the units sit behind a pill; in a side panel they show as chips */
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
	/** Why the mint wouldn't quote it, in its own words */
	public readonly failure = signal<string | null>(null);
	/** The quote under review, one level deeper */
	public readonly review = signal<EcashPayReview | null>(null);
	public readonly text = toSignal(this.form.controls.request.valueChanges, {initialValue: ''});

	public readonly token = computed(() => findEcashToken(this.text()));

	/** What was pasted read as something to pay, or why it can't be paid; null while empty or a token */
	public readonly pick = computed((): EcashSendPick | null => {
		const text = this.text().trim();
		if (text === '' || this.token()) return null;
		return this.pickPayment(parsePayment(text));
	});

	/** The method what was pasted reads as */
	public readonly detected = computed(() => this.pick()?.option?.kind ?? null);

	public readonly display = computed(() => ECASH_METHOD_DISPLAY[this.detected() ?? this.method()]);

	public readonly label = computed(() => this.display().request_title ?? 'Pay to');

	public readonly placeholder = computed(() => (this.method() === 'auto' ? 'Invoice, offer or address' : this.display().title));

	/** The amount and description what was pasted carries, for the line under the field */
	public readonly summary = computed(() => {
		const option = this.pick()?.option;
		if (!option || option.amount_msat === null) return null;
		return {...getEcashRequestAmount(option.amount_msat), description: option.description};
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

	public readonly can_review = computed(() => !!this.pick()?.option && !this.quoting());

	/** The last quote reviewed, offered again on coming back while it's for the same request, mint and unit and still open */
	private parked: EcashPayParked | null = null;

	/** Editing the field clears a refusal */
	constructor() {
		this.form.controls.request.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.failure.set(null));
	}

	/* *******************************************************
		Pay to
	******************************************************** */

	/** Asks for the method list, unless a quote is being made */
	public onMethods(): void {
		if (!this.quoting()) this.methods.emit();
	}

	/** The reading to pay among those it pays by; an invoice without an amount waits for the amount entry */
	private pickPayment(options: PaymentOption[]): EcashSendPick {
		const pick = pickEcashSendOption(options, this.mint(), this.unit(), DateTime.now().toUnixInteger(), this.kinds());
		if (pick.option?.kind === 'bolt11' && pick.option.amount_msat === null) return {option: null, reason: 'This invoice has no amount'};
		return pick;
	}

	/* *******************************************************
		Mint and unit
	******************************************************** */

	/** Opens the mint list, one level deeper, unless a quote is being made */
	public onOpenMints(): void {
		if (this.quoting()) return;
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

	/** Pays in another unit the mint holds */
	public onUnit(unit: string): void {
		if (!this.quoting()) this.unit.set(unit);
	}

	/* *******************************************************
		Review
	******************************************************** */

	/** Asks the mint for a quote, or offers the parked one again, and reviews it one level deeper; a refusal stays on the form in the server's or the mint's own words */
	public onReview(): void {
		const option = this.pick()?.option;
		if (!option || !this.can_review()) return;
		const parked = this.findParked(option);
		if (parked) return this.motion.go('forward', () => this.review.set(parked));
		const mint_id = this.mint().id;
		const unit = this.unit();
		this.motion.go('inplace', () => this.quoting.set(true));
		this.failure.set(null);
		this.ecashService
			.newMeltQuote({mint_id, method: option.kind, unit, request: option.request})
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

	/** The parked quote, while it's for the same request, mint and unit and the mint hasn't expired it */
	private findParked(option: PaymentDecoded): EcashPayParked | null {
		const parked = this.parked;
		const same = parked?.option.request === option.request && parked.mint_id === this.mint().id && parked.unit === this.unit();
		const expiry = parked?.quote.expiry ?? null;
		return same && expiry !== null && expiry > DateTime.now().toUnixInteger() ? parked : null;
	}
}

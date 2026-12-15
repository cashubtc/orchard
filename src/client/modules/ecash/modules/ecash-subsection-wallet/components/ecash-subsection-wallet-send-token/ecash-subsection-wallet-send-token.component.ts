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
import {takeUntilDestroyed, toObservable, toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {EMPTY, catchError, switchMap, tap, timer} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import {fromDisplayAmount, toDisplayAmount} from '@client/modules/local/helpers/unit.helpers';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashSendTokenPreview} from '@client/modules/ecash/classes/ecash-send-token-preview.class';
import {getEcashMintUnitChips} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {checkEcashPreview} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-preview.helpers';
import {
	EcashPreviewCheck,
	EcashSendSource,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
import {EcashSubsectionWalletMemoFieldComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-memo-field/ecash-subsection-wallet-memo-field.component';
/* Shared Dependencies */
import {WalletOperationState} from '@shared/generated.types';

/** Typing settles this long before the send is priced */
const PREVIEW_DELAY_MS = 300;
const WATCH_LOST = 'Lost the connection; the send finishes on its own';

@Component({
	selector: 'orc-ecash-subsection-wallet-send-token',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-send-token.component.html',
	styleUrl: './ecash-subsection-wallet-send-token.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashSubsectionWalletSendTokenComponent {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly motion = inject(FormPanelMotionService);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	/** In a bottom sheet the keypad enters the amount, and the unit and Max sit under it */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;
	public readonly form = new FormGroup({
		amount: new FormControl<number | null>(null),
		memo: new FormControl<string>('', {nonNullable: true}),
	});

	public readonly start = input.required<EcashSendSource>();
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();

	public readonly methods = output<void>();
	public readonly sent = output<EcashOperation>();
	public readonly failed = output<void>();

	public readonly mint = linkedSignal(() => this.start().mint);
	public readonly unit = linkedSignal(() => this.start().unit);
	public readonly picking = signal<boolean>(false);
	public readonly check = signal<EcashPreviewCheck<EcashSendTokenPreview> | null>(null);
	public readonly maxing = signal<boolean>(false);
	public readonly creating = signal<boolean>(false);
	public readonly failure = signal<string | null>(null);
	/** A send whose watch dropped still runs, so the same amount isn't offered again until it's edited */
	public readonly lost = signal<boolean>(false);
	public readonly memo_open = signal<boolean>(false);
	public readonly amount = toSignal(this.form.controls.amount.valueChanges, {initialValue: null});
	public readonly amount_status = toSignal(this.form.controls.amount.statusChanges, {initialValue: 'VALID'});

	/** The units the mint holds ecash in, with what it holds */
	public readonly chips = computed(() => getEcashMintUnitChips(this.balances(), this.mint().id));

	/** What the mint holds in the unit */
	public readonly balance = computed(() => this.chips().find((chip) => chip.unit === this.unit())?.amount ?? 0);

	/** The entered amount in the unit's base units, as the mint counts it */
	public readonly base_amount = computed(() => {
		const amount = this.amount();
		return amount === null ? null : fromDisplayAmount(this.unit(), amount);
	});

	/** A token can be made once the priced amount is the one entered and the mint holds enough for it */
	public readonly can_create = computed(() => {
		const preview = this.check()?.preview;
		return (
			!!preview?.sufficient &&
			preview.amount === this.base_amount() &&
			this.amount_status() === 'VALID' &&
			!this.creating() &&
			!this.lost()
		);
	});

	/** The send to price: the mint, the unit and a whole amount; a changed balance prices it again */
	private readonly priced = computed(() => ({
		mint_id: this.mint().id,
		unit: this.unit(),
		amount: this.base_amount(),
		balance: this.balance(),
	}));

	private readonly memo_field = viewChild(EcashSubsectionWalletMemoFieldComponent);

	/** Prices each change once typing settles, a newer one cancelling the last; editing the amount clears a refusal or a dropped watch */
	constructor() {
		this.form.controls.amount.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
			this.failure.set(null);
			this.lost.set(false);
		});
		toObservable(this.priced)
			.pipe(
				tap(() => this.check.set(null)),
				switchMap(({mint_id, unit, amount}) =>
					amount && Number.isInteger(amount)
						? timer(PREVIEW_DELAY_MS).pipe(
								switchMap(() => checkEcashPreview(this.ecashService.previewSendToken({mint_id, unit, amount}))),
							)
						: EMPTY,
				),
				takeUntilDestroyed(),
			)
			.subscribe((check) => this.check.set(check));
	}

	/* *******************************************************
		Amount
	******************************************************** */

	/** Asks for the method list, unless a token is being made */
	public onMethods(): void {
		if (!this.creating()) this.methods.emit();
	}

	/** Opens the mint list, one level deeper, unless a token is being made */
	public onOpenMints(): void {
		if (this.creating()) return;
		this.motion.go('forward', () => this.picking.set(true));
	}

	/** Closes the mint list, back to the form */
	public onCloseMints(): void {
		this.motion.go('back', () => this.picking.set(false));
	}

	/** Sends from another mint in the same unit, back on the form */
	public onPickMint(mint: EcashMint): void {
		this.motion.go('back', () => {
			this.picking.set(false);
			if (mint.id === this.mint().id) return;
			this.mint.set(mint);
			this.form.controls.amount.reset();
		});
	}

	/** Switches the unit, clearing an amount entered at the old unit's precision */
	public onUnit(unit: string): void {
		if (this.creating()) return;
		this.unit.set(unit);
		this.form.controls.amount.reset();
	}

	/** Fills in the most the mint can send in the unit, the redeemer's fee left aside; an answer for a mint or unit since left is dropped */
	public onMax(): void {
		if (this.maxing() || this.creating()) return;
		this.maxing.set(true);
		const mint_id = this.mint().id;
		const unit = this.unit();
		this.ecashService
			.previewSendToken({mint_id, unit, max: true})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (preview) => {
					this.maxing.set(false);
					if (this.mint().id !== mint_id || this.unit() !== unit) return;
					this.form.controls.amount.markAsDirty();
					this.form.controls.amount.setValue(toDisplayAmount(unit, preview.amount));
				},
				error: (error: unknown) => {
					this.maxing.set(false);
					this.check.set({preview: null, error: getRequestErrorDescription(error)});
				},
			});
	}

	/** Opens the memo the sheet keeps folded, focused and in place of the keypad, or folds it again; a written memo is kept */
	public onToggleMemo(): void {
		this.memo_open.update((open) => !open);
		if (this.memo_open()) afterNextRender(() => this.memo_field()?.focus(), {injector: this.injector});
	}

	/* *******************************************************
		Send
	******************************************************** */

	/** Makes the token; the panel closes telling the page a send may still be running, until the token exists or is refused */
	public onCreate(): void {
		const amount = this.base_amount();
		if (!amount || !this.can_create()) return;
		this.motion.go('inplace', () => this.creating.set(true));
		this.failure.set(null);
		this.form.controls.memo.disable();
		this.panelRef.setResult(true);
		const memo = this.form.controls.memo.value.trim() || null;
		this.ecashService
			.sendToken({mint_id: this.mint().id, unit: this.unit(), amount, memo})
			.pipe(
				catchError((error: unknown) => {
					this.panelRef.setResult(false);
					this.onFailed(getRequestErrorDescription(error));
					return EMPTY;
				}),
				switchMap((operation) => this.ecashService.settle(operation)),
				takeUntilDestroyed(this.destroyRef),
			)
			.subscribe({
				next: (operation) => this.onSettled(operation),
				error: (error: unknown) =>
					error instanceof OrchardErrors ? this.onFailed(getRequestErrorDescription(error)) : this.onLost(),
			});
	}

	/** Hands on the token once it exists, or says why the send failed */
	private onSettled(operation: EcashOperation): void {
		this.panelRef.setResult(false);
		if (operation.state === WalletOperationState.Failed) return this.onFailed(operation.error ?? 'Send failed');
		this.sent.emit(operation);
	}

	/** Unlocks the form with the server's or the mint's own reason, and tells the page its balances may be stale */
	private onFailed(message: string): void {
		this.motion.go('inplace', () => this.creating.set(false));
		this.form.controls.memo.enable();
		this.failure.set(message);
		this.failed.emit();
	}

	/** Says the send finishes on its own, holding Create until the amount changes so it isn't made twice */
	private onLost(): void {
		this.lost.set(true);
		this.onFailed(WATCH_LOST);
	}
}

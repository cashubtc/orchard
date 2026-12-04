/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
/* Vendor Dependencies */
import {EMPTY, catchError, switchMap} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import {getUnitMeta} from '@client/modules/local/helpers/unit.helpers';
import type {PaymentDecoded} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {getEcashRequestPrice} from '@client/modules/ecash/helpers/ecash-send.helpers';
import {getEcashAmountText} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
/* Shared Dependencies */
import {WalletOperationState} from '@shared/generated.types';

/** Where a payment stands: being reviewed, being paid, or how it ended */
type EcashPayStep = 'review' | 'paying' | 'paid' | 'failed';

const WATCH_LOST = 'Lost the connection; the payment finishes on its own';

@Component({
	selector: 'orc-ecash-general-pay-review',
	standalone: false,
	templateUrl: './ecash-general-pay-review.component.html',
	styleUrl: './ecash-general-pay-review.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralPayReviewComponent {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly motion = inject(FormPanelMotionService);
	private readonly destroyRef = inject(DestroyRef);

	public readonly quote = input.required<EcashMeltQuote>();
	public readonly option = input.required<PaymentDecoded>();
	public readonly mint = input.required<EcashMint>();
	public readonly unit = input.required<string>();

	public readonly back = output<void>();
	/** Asks to pay from another mint */
	public readonly change = output<void>();
	/** The wallet's ecash moved: a payment started, or ended paid or failed */
	public readonly moved = output<EcashOperation>();

	public readonly step = signal<EcashPayStep>('review');
	public readonly requoting = signal<boolean>(false);
	/** Why the payment was refused or failed, in the server's or the mint's own words */
	public readonly failure = signal<string | null>(null);
	/** A payment whose watch dropped still runs, so it isn't paid again */
	public readonly lost = signal<boolean>(false);
	/** The payment once it ended */
	public readonly operation = signal<EcashOperation | null>(null);

	/** The quote as last asked for; Try again asks for a fresh one */
	public readonly current = linkedSignal(() => this.quote());

	/** How the payment is made and what it may cost: Lightning has one way */
	public readonly way = computed(() => this.current().fees[0]);

	public readonly amount_text = computed(() => getEcashAmountText(this.unit(), this.current().amount));

	/** What the payee gets, shown when it's priced in another asset than the one paying */
	public readonly recipient_gets = computed(() => {
		const price = getEcashRequestPrice(this.option(), this.current().amount_msat);
		return price && getUnitMeta(price.unit).asset !== getUnitMeta(this.unit()).asset ? price : null;
	});

	/** The mint holds too little to cover the amount and the most the fee could be */
	public readonly short = computed(() => this.step() === 'review' && !this.way().sufficient);

	/** What paying cost: the fee the mint took, with the amount */
	public readonly paid_fee = computed(() => this.operation()?.fee ?? 0);

	public readonly can_pay = computed(() => this.step() === 'review' && this.way().sufficient && !this.requoting() && !this.lost());

	/* *******************************************************
		Pay
	******************************************************** */

	/** Pays the quote, telling the page as it starts; the panel closes telling the page which payment may still run, until it's paid or fails */
	public onPay(): void {
		if (!this.can_pay()) return;
		this.motion.go('inplace', () => this.step.set('paying'));
		this.failure.set(null);
		this.ecashService
			.payMeltQuote({
				mint_id: this.mint().id,
				method: this.option().kind,
				unit: this.unit(),
				quote_id: this.current().quote_id,
				fee_index: this.way().fee_index,
			})
			.pipe(
				catchError((error: unknown) => {
					this.onRefused(getRequestErrorDescription(error));
					return EMPTY;
				}),
				switchMap((operation) => {
					this.panelRef.setResult({operation_id: operation.id});
					this.moved.emit(operation);
					return this.ecashService.finish(operation);
				}),
				takeUntilDestroyed(this.destroyRef),
			)
			.subscribe({
				next: (operation) => this.onSettled(operation),
				error: (error: unknown) =>
					error instanceof OrchardErrors ? this.onRefused(getRequestErrorDescription(error)) : this.onLost(),
			});
	}

	/** Shows the receipt, or the mint's reason it failed when it gave one, and tells the page */
	private onSettled(operation: EcashOperation): void {
		this.panelRef.setResult(false);
		this.motion.go('inplace', () => {
			this.operation.set(operation);
			this.step.set(operation.state === WalletOperationState.Failed ? 'failed' : 'paid');
		});
		if (operation.state === WalletOperationState.Failed) this.failure.set(operation.error);
		this.moved.emit(operation);
	}

	/** Back on the review with why the server or the mint refused it; nothing was paid */
	private onRefused(message: string): void {
		this.panelRef.setResult(false);
		this.motion.go('inplace', () => this.step.set('review'));
		this.failure.set(message);
	}

	/** Says the payment finishes on its own, holding Pay so it isn't paid twice */
	private onLost(): void {
		this.lost.set(true);
		this.motion.go('inplace', () => this.step.set('review'));
		this.failure.set(WATCH_LOST);
	}

	/* *******************************************************
		Again
	******************************************************** */

	/** Asks the mint for a fresh quote for the same amount after a failure, back on the review */
	public onRetry(): void {
		if (this.requoting()) return;
		this.requoting.set(true);
		this.failure.set(null);
		const option = this.option();
		this.ecashService
			.newMeltQuote({
				mint_id: this.mint().id,
				method: option.kind,
				unit: this.unit(),
				request: option.request,
				amount_msat: this.current().amount_msat,
			})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (quote) =>
					this.motion.go('inplace', () => {
						this.current.set(quote);
						this.operation.set(null);
						this.step.set('review');
						this.requoting.set(false);
					}),
				error: (error: unknown) => {
					this.requoting.set(false);
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}

	/** Closes the panel */
	public onDone(): void {
		this.panelRef.close();
	}
}

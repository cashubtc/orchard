/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {EMPTY, catchError, switchMap, timer} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import type {PaymentDecoded} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {
	getEcashCountText,
	getEcashPaySpeeds,
	pickEcashPaySpeed,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-send.helpers';
import type {EcashPaySpeed} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet-send.types';
import {EcashPayMethod} from '@client/modules/ecash/modules/ecash-subsection-wallet/classes/ecash-pay-method.class';
import {getEcashAmountText} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
/* Shared Dependencies */
import {WalletOperationState} from '@shared/generated.types';

/** Where a payment stands: being reviewed, being paid, sent and waiting on blocks, or how it ended */
type EcashPayStep = 'review' | 'paying' | 'sent' | 'paid' | 'failed';

const WATCH_LOST = 'Lost the connection; the payment finishes on its own';
const COPIED_MS = 2000;

@Component({
	selector: 'orc-ecash-subsection-wallet-pay-review',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-pay-review.component.html',
	styleUrl: './ecash-subsection-wallet-pay-review.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletPayReviewComponent {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly motion = inject(FormPanelMotionService);
	private readonly clipboard = inject(Clipboard);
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
	/** The payment once it went out or ended */
	public readonly operation = signal<EcashOperation | null>(null);
	public readonly copied = signal<boolean>(false);

	/** The quote as last asked for; Try again asks for a fresh one */
	public readonly current = linkedSignal(() => this.quote());

	/** The rules of the method it pays by */
	public readonly pay_method = computed(() => EcashPayMethod.of(this.option().kind));

	/** The ways to pay, fastest first, each named for the list */
	public readonly speeds = computed(() => getEcashPaySpeeds(this.current().fees));

	/** How the payment is made and what it may cost: the speed picked, starting where the balance allows */
	public readonly way = linkedSignal(() => pickEcashPaySpeed(this.speeds()).fee);

	/** The speeds show as a list to choose from while reviewing, when the mint offers more than one */
	public readonly speed_list = computed(() => this.step() === 'review' && this.speeds().length > 1);

	public readonly amount_text = computed(() => getEcashAmountText(this.unit(), this.current().amount));

	/** What the payee gets, shown when it's priced in another asset than the one paying */
	public readonly recipient_gets = computed(() => this.pay_method().recipientGets(this.option(), this.current(), this.unit()));

	/** The mint holds too little to cover the amount and the most the fee could be */
	public readonly short = computed(() => this.step() === 'review' && !this.way().sufficient);

	/** What paying cost: the fee the mint took, with the amount */
	public readonly paid_fee = computed(() => this.operation()?.fee ?? 0);

	/** How far a sent payment has confirmed, as Orchard's node sees it */
	public readonly confirming = computed(() => {
		const count = this.operation()?.confirmations ?? 0;
		return count > 0 ? getEcashCountText(count, 'confirmation') : 'waiting for confirmation';
	});

	/** The transaction the payment went out in, once the mint names it */
	public readonly txid = computed(() => {
		const operation = this.operation();
		return operation ? this.pay_method().transaction(operation) : null;
	});

	public readonly can_pay = computed(() => this.step() === 'review' && this.way().sufficient && !this.requoting() && !this.lost());

	/* *******************************************************
		Speed
	******************************************************** */

	/** Pays at another speed the balance covers */
	public onSpeed(speed: EcashPaySpeed): void {
		if (this.step() === 'review' && speed.fee.sufficient) this.way.set(speed.fee);
	}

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
					if (error instanceof OrchardErrors) this.onRefused(getRequestErrorDescription(error));
					else this.onLost();
					return EMPTY;
				}),
				switchMap((operation) => {
					this.panelRef.setResult({operation_id: operation.id});
					this.moved.emit(operation);
					return this.ecashService.follow(operation);
				}),
				takeUntilDestroyed(this.destroyRef),
			)
			.subscribe({
				next: (operation) => this.onUpdate(operation),
				error: (error: unknown) =>
					error instanceof OrchardErrors ? this.onRefused(getRequestErrorDescription(error)) : this.onLost(),
			});
	}

	/** Shows a payment that went out and waits on blocks as sent, and one that ended as its receipt or failure */
	private onUpdate(operation: EcashOperation): void {
		if (operation.ended) return this.onSettled(operation);
		if (operation.state !== WalletOperationState.Pending || !this.pay_method().confirms) return;
		if (this.step() === 'sent') return this.operation.set(operation);
		this.motion.go('inplace', () => {
			this.operation.set(operation);
			this.step.set('sent');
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

	/** Says the payment finishes on its own, holding Pay so it isn't paid twice, and has the page reload its activity once the panel closes */
	private onLost(): void {
		this.panelRef.setResult(true);
		this.lost.set(true);
		this.motion.go('inplace', () => this.step.set('review'));
		this.failure.set(WATCH_LOST);
	}

	/* *******************************************************
		Receipt
	******************************************************** */

	/** Copies the transaction id, saying so for a moment */
	public onCopyTxid(): void {
		const txid = this.txid();
		if (!txid || !this.clipboard.copy(txid)) return;
		this.motion.go('inplace', () => this.copied.set(true));
		timer(COPIED_MS)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(() => this.motion.go('inplace', () => this.copied.set(false)));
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
		const method = this.pay_method();
		this.ecashService
			.newMeltQuote({
				mint_id: this.mint().id,
				method: option.kind,
				unit: this.unit(),
				request: option.request,
				...method.args(method.asked(this.current())),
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

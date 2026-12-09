/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal} from '@angular/core';
import {takeUntilDestroyed, toObservable, toSignal} from '@angular/core/rxjs-interop';
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
import {EMPTY, catchError, map, switchMap, takeWhile, timer} from 'rxjs';
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {getEcashCountText} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-send.helpers';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-subsection-wallet/constants/ecash-subsection-wallet.constants';
import {
	getEcashCountdown,
	getEcashMintBalance,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {EcashMethod, EcashReceived} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/** How long Copy reads Copied */
const COPIED_MS = 2000;
/** How often the countdown moves along */
const COUNTDOWN_TICK_MS = 1000;

@Component({
	selector: 'orc-ecash-subsection-wallet-mint-quote',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-mint-quote.component.html',
	styleUrl: './ecash-subsection-wallet-mint-quote.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletMintQuoteComponent {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly clipboard = inject(Clipboard);
	private readonly motion = inject(FormPanelMotionService);
	private readonly destroyRef = inject(DestroyRef);

	public readonly can_share: boolean = typeof navigator.share === 'function';
	/** In a bottom sheet the address sits under its label, full width */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly quote = input.required<EcashMintQuote>();
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input<EcashBalance[]>([]);

	public readonly back = output<void>();
	/** A new quote replaced the expired one */
	public readonly renewed = output<EcashMintQuote>();
	/** Asks for a new one on other terms */
	public readonly replace = output<void>();

	public readonly copied = signal<boolean>(false);
	public readonly renewing = signal<boolean>(false);
	/** Why the last new invoice was refused */
	public readonly failure = signal<string | null>(null);

	/** The quote as last seen, from the watch or a new invoice */
	public readonly current = linkedSignal(() => this.quote());

	/** How the quote's method shows; the server only hands out quotes by methods the wallet knows */
	public readonly display = computed(() => ECASH_METHOD_DISPLAY[this.current().method as EcashMethod]);

	/** Takes payment after payment, so it stays on show as its total grows */
	public readonly reusable = computed(() => this.display().reusable);

	/** Payers send what they like, as to an address, so there's no amount to show */
	public readonly amountless = computed(() => this.display().amount === 'none');

	/** Can be made again on other terms, from a New form */
	public readonly replaceable = computed(() => this.display().amount === 'optional');

	/** What payers pay to, in a sentence: invoice, offer or address */
	public readonly noun = computed(() => this.display().title.toLowerCase());

	/** A one-time quote's ecash landed in the wallet */
	public readonly received = computed(() => !this.reusable() && this.current().received > 0);

	/** Paid, with the ecash still being minted */
	public readonly paying = computed(() => this.current().amount_paid > this.current().received);

	/** What payers pay to, until a one-time quote's ecash lands; a reusable one is the screen receiving opens on */
	public readonly title = computed(() =>
		this.reusable() || this.received() ? 'Receive' : (this.display().request_title ?? this.display().title),
	);

	/** Seconds until payers should stop paying it; null when it never expires */
	public readonly seconds_left = computed(() => {
		const expiry = this.current().expiry;
		return expiry === null ? null : expiry - this.now();
	});

	/** Past its expiry with nothing still being minted, so payers can't pay it */
	public readonly expired = computed(() => {
		const left = this.seconds_left();
		return left !== null && left <= 0 && !this.paying() && !this.received();
	});

	/** A status row under the QR, which an offer that never expires doesn't need */
	public readonly has_status = computed(() => !this.reusable() || this.current().expiry !== null);

	public readonly countdown = computed(() => {
		const left = this.seconds_left();
		return left === null ? null : getEcashCountdown(left);
	});

	public readonly mint_name = computed(() => this.mint()?.display_name ?? '');

	/** The least the mint takes per payment by the method, where it sets one */
	public readonly minimum = computed(() => this.mint_method()?.min_amount ?? null);

	/** Deposits Orchard's Bitcoin node sees before the mint credits them: those the mint will credit, else ones under its minimum that it never will */
	public readonly confirming = computed(() => {
		const deposits = this.current().deposits;
		if (deposits.length === 0) return null;
		const creditable = deposits.filter((deposit) => deposit.amount >= (this.minimum() ?? 0));
		const shown = creditable.length > 0 ? creditable : deposits;
		return {
			amount: shown.reduce((total, deposit) => total + deposit.amount, 0),
			under: creditable.length === 0,
			progress: this.depositProgress(Math.min(...shown.map((deposit) => deposit.confirmations))),
		};
	});

	/** What the wallet now holds at the quote's mint in its unit, live from the wallet page */
	public readonly balance = computed(() => getEcashMintBalance(this.balances(), this.current().mint_id, this.current().unit));

	public readonly landed = computed((): EcashReceived => ({amount: this.current().received, unit: this.current().unit, reclaim: null}));

	private readonly mint = computed(() => this.mints().find((mint) => mint.id === this.current().mint_id) ?? null);

	/** The mint's rules for the quote's method in its unit */
	private readonly mint_method = computed(() => this.mint()?.getMintMethod(this.current().method, this.current().unit) ?? null);

	/** The expiry to count down to, paused while a payment is minted and gone once a one-time quote's ecash lands; null when it never expires */
	private readonly counting_to = computed(() => (this.paying() || this.received() ? null : this.current().expiry));

	/** Unix seconds now, ticking only while counting down, through the tick that reaches the expiry */
	private readonly now = toSignal(
		toObservable(this.counting_to).pipe(
			switchMap((expiry) =>
				expiry === null
					? EMPTY
					: timer(0, COUNTDOWN_TICK_MS).pipe(
							map(() => DateTime.now().toUnixInteger()),
							takeWhile((now) => now < expiry, true),
						),
			),
		),
		{initialValue: DateTime.now().toUnixInteger()},
	);

	/** Changes only when a new invoice replaces the quote, so the watch isn't restarted by every update */
	private readonly quote_id = computed(() => this.current().id);

	/** Watches the quote shown until it takes no more payments */
	constructor() {
		toObservable(this.quote_id)
			.pipe(
				switchMap((quote_id) => this.ecashService.watchMintQuote(quote_id).pipe(catchError(() => EMPTY))),
				takeUntilDestroyed(),
			)
			.subscribe((quote) => this.onQuote(quote));
	}

	/* *******************************************************
		Quote
	******************************************************** */

	/** Takes each change to the quote, moving in place as more of its ecash lands; a one-time quote then shows Received */
	private onQuote(quote: EcashMintQuote): void {
		if (quote.id !== this.current().id || this.received()) return;
		if (quote.received === this.current().received) return this.current.set(quote);
		this.motion.go('inplace', () => this.current.set(quote));
	}

	/** Makes a new invoice on the same terms in place of the expired one; a refusal says why in the server's or the mint's own words */
	public onRenew(): void {
		if (this.renewing()) return;
		const {mint_id, method, unit, amount, description} = this.current();
		this.motion.go('inplace', () => this.renewing.set(true));
		this.failure.set(null);
		this.ecashService
			.newMintQuote({mint_id, method, unit, amount, description})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (quote) => {
					this.motion.go('inplace', () => {
						this.current.set(quote);
						this.renewing.set(false);
					});
					this.renewed.emit(quote);
				},
				error: (error: unknown) => {
					this.motion.go('inplace', () => this.renewing.set(false));
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}

	/** How far a deposit is toward the mint's confirmation count, and that it waits on the mint once there */
	private depositProgress(seen: number): string {
		const required = this.mint_method()?.options?.confirmations ?? null;
		if (required === null) return getEcashCountText(seen, 'confirmation');
		return seen >= required ? 'confirmed, waiting for the mint' : `${seen} of ${required} confirmations`;
	}

	/** Copies what payers pay to, reading Copied for a moment */
	public onCopy(): void {
		if (!this.clipboard.copy(this.current().request)) return;
		this.motion.go('inplace', () => this.copied.set(true));
		timer(COPIED_MS)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(() => this.motion.go('inplace', () => this.copied.set(false)));
	}

	/** Hands what payers pay to the device's share sheet; closing the sheet without sharing is fine */
	public onShare(): void {
		navigator.share({text: this.current().request}).catch(() => undefined);
	}

	/** Closes the panel */
	public onDone(): void {
		this.panelRef.close();
	}
}

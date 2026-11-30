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
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup} from '@angular/forms';
/* Vendor Dependencies */
import {EMPTY, Observable, catchError, map, of, switchMap, tap, timer} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {formatOrchardError, toConnectionError} from '@client/modules/error/helpers/error.helpers';
import {getMintUri} from '@client/modules/mint/helpers/mint-uri.helpers';
import {toDisplayAmount} from '@client/modules/local/helpers/unit.helpers';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashReceiveTokenPreview} from '@client/modules/ecash/classes/ecash-receive-token-preview.class';
import {findEcashToken} from '@client/modules/ecash/helpers/ecash-send.helpers';
import {EcashGeneralPaymentInputComponent} from '@client/modules/ecash/modules/ecash-general/components/ecash-general-payment-input/ecash-general-payment-input.component';
/* Shared Dependencies */
import {WalletMintMatch, WalletOperationState} from '@shared/generated.types';

/** Where receiving a token stands: pasting it, reviewing what it holds, or received */
type EcashReceiveTokenStep = 'paste' | 'review' | 'done';

/** What checking the pasted text found: a token's preview, or why there's none */
type EcashReceiveTokenCheck = {preview: EcashReceiveTokenPreview; error: null} | {preview: null; error: string};

/** Typing settles this long before the text is checked */
const CHECK_DELAY_MS = 300;
const WATCH_LOST = 'Lost the connection; the receive finishes on its own';

@Component({
	selector: 'orc-ecash-general-receive-token',
	standalone: false,
	templateUrl: './ecash-general-receive-token.component.html',
	styleUrl: './ecash-general-receive-token.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralReceiveTokenComponent {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly destroyRef = inject(DestroyRef);
	private readonly injector = inject(Injector);

	public readonly form = new FormGroup({
		token: new FormControl<string>('', {nonNullable: true}),
	});

	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();

	public readonly methods = output<void>();
	public readonly received = output<EcashOperation>();

	public readonly step = signal<EcashReceiveTokenStep>('paste');
	public readonly checking = signal<boolean>(false);
	public readonly error = signal<string | null>(null);
	public readonly preview = signal<EcashReceiveTokenPreview | null>(null);
	public readonly receiving = signal<boolean>(false);
	public readonly failure = signal<string | null>(null);
	public readonly operation = signal<EcashOperation | null>(null);

	/** The token is from a mint the wallet doesn't have */
	public readonly new_mint = computed(() => this.preview()?.mint.match === null);

	/** The token is from a wallet mint, at a URL the wallet doesn't have for it yet */
	public readonly new_url = computed(() => this.preview()?.mint.match === WalletMintMatch.Pubkey);

	/** The token's mint by its own name, falling back to its address */
	public readonly mint_name = computed(() => {
		const lookup = this.preview()?.mint;
		if (!lookup) return '';
		const wallet_mint = this.mints().find((mint) => mint.id === lookup.mint_id);
		return wallet_mint?.display_name ?? lookup.info?.name ?? getMintUri(lookup.url).label;
	});

	/** The address the token names its mint by */
	public readonly mint_address = computed(() => getMintUri(this.preview()?.mint.url ?? '').label);

	/** What receiving adds to the wallet besides the ecash */
	public readonly caption = computed(() => {
		if (this.new_url()) return `Same mint as ${this.mint_name()}, matched by its key. This URL is added to it.`;
		if (this.new_mint()) return `${this.mint_name()} is added to your wallet and holds this ecash.`;
		return null;
	});

	/** What lands in the wallet: the token less the mint's fee */
	public readonly landing = computed(() => {
		const preview = this.preview();
		return preview ? preview.amount - preview.fee : 0;
	});

	public readonly landing_text = computed(() => {
		const preview = this.preview();
		return preview ? String(toDisplayAmount(preview.unit, this.landing())) : '';
	});

	/** The mint the ecash landed at, by its name once the wallet has it */
	public readonly received_mint = computed(
		() => this.mints().find((mint) => mint.id === this.operation()?.mint_id)?.display_name ?? this.mint_name(),
	);

	/** What the wallet now holds at that mint in the received unit, live from the wallet page */
	public readonly received_balance = computed(() => {
		const operation = this.operation();
		if (!operation) return null;
		const unit = operation.unit.toLowerCase();
		const balance = this.balances().find((item) => item.mint_id === operation.mint_id && item.unit.toLowerCase() === unit);
		return balance?.balance ?? null;
	});

	private readonly payment_input = viewChild(EcashGeneralPaymentInputComponent);

	/** Each edit is checked once typing settles; a newer edit cancels the check in flight */
	constructor() {
		this.form.controls.token.valueChanges
			.pipe(
				tap(() => this.onToken()),
				switchMap((text) => (text.trim() === '' ? EMPTY : timer(CHECK_DELAY_MS).pipe(switchMap(() => this.check(text))))),
				takeUntilDestroyed(),
			)
			.subscribe((check) => this.onChecked(check));
	}

	/* *******************************************************
		Token
	******************************************************** */

	/** Editing the field drops what was found for the last text */
	private onToken(): void {
		this.preview.set(null);
		this.error.set(null);
		this.failure.set(null);
		this.checking.set(false);
	}

	/** Asks the server what a token holds; text that isn't a token never reaches it */
	private check(text: string): Observable<EcashReceiveTokenCheck> {
		const token = findEcashToken(text);
		if (token === null) return of({preview: null, error: 'That is not an ecash token.'});
		this.checking.set(true);
		return this.ecashService.previewReceiveToken(token).pipe(
			map((preview) => ({preview, error: null})),
			catchError((error: unknown) => of({preview: null, error: this.describeError(error)})),
		);
	}

	/** The server's or the mint's own message for a refusal, or why Orchard's server couldn't be reached */
	private describeError(error: unknown): string {
		return formatOrchardError(error instanceof OrchardErrors ? error.errors[0] : toConnectionError(error)).description;
	}

	/** Reviews a token that can still be received; otherwise says why on the field */
	private onChecked(check: EcashReceiveTokenCheck): void {
		this.checking.set(false);
		if (check.error !== null) return this.setError(check.error);
		if (check.preview.claimed) return this.setError('This token was already claimed.');
		this.preview.set(check.preview);
		this.step.set('review');
	}

	/** Shows why the text can't be received, under the field */
	private setError(error: string): void {
		this.error.set(error);
		this.form.controls.token.setErrors({token: true});
		this.form.controls.token.markAsTouched();
	}

	/** Returns to the field from the review, focused for another paste */
	public onBack(): void {
		this.step.set('paste');
		afterNextRender(() => this.payment_input()?.focus(), {injector: this.injector});
	}

	/** Returns to the review of a token already checked */
	public onContinue(): void {
		if (this.preview() !== null) this.step.set('review');
	}

	/* *******************************************************
		Receive
	******************************************************** */

	/** Receives the token, adding its mint or its URL to the wallet when the wallet doesn't have them; the panel closes telling the page a receive may still be running, until it lands or is refused */
	public onReceive(): void {
		const preview = this.preview();
		const token = findEcashToken(this.form.controls.token.value);
		if (!preview || !token || this.receiving()) return;
		this.receiving.set(true);
		this.failure.set(null);
		this.panelRef.setResult(true);
		this.ecashService
			.receiveToken({token, add_mint: preview.mint.match !== WalletMintMatch.Url})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (operation) => this.settle(operation),
				error: (error: unknown) => {
					this.panelRef.setResult(false);
					this.onFailed(this.describeError(error));
				},
			});
	}

	/** Shows a finished receive, or watches one still running until it settles; anything but finalized is a failure */
	private settle(operation: EcashOperation): void {
		if (operation.state === WalletOperationState.Finalized) return this.onReceived(operation);
		if (operation.state !== WalletOperationState.Executing) return this.onFailed(operation.error ?? 'Receive failed');
		this.ecashService
			.watchSettled(operation.id)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (settled) => this.settle(settled),
				error: (error: unknown) => this.onFailed(error instanceof OrchardErrors ? this.describeError(error) : WATCH_LOST),
			});
	}

	/** Lands on Received and tells the wallet page, which reloads what changed */
	private onReceived(operation: EcashOperation): void {
		this.operation.set(operation);
		this.receiving.set(false);
		this.step.set('done');
		this.panelRef.setResult(false);
		this.received.emit(operation);
	}

	/** Unlocks the review, saying why in the panel with the server's or the mint's own message */
	private onFailed(message: string): void {
		this.receiving.set(false);
		this.failure.set(message);
	}

	/** Closes the panel */
	public onDone(): void {
		this.panelRef.close();
	}
}

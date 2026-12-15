/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	Injector,
	OnInit,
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
import {EMPTY, Observable, catchError, of, switchMap, tap, timer} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
import {getMintUri} from '@client/modules/mint/helpers/mint-uri.helpers';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashReceiveTokenPreview} from '@client/modules/ecash/classes/ecash-receive-token-preview.class';
import {findEcashToken} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-send.helpers';
import {EcashSubsectionWalletPaymentInputComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-payment-input/ecash-subsection-wallet-payment-input.component';
import {
	getEcashAmountText,
	getEcashMintBalance,
	getEcashReceived,
	isEcashOperationSettled,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {checkEcashPreview} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-preview.helpers';
import {EcashPreviewCheck} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
/* Shared Dependencies */
import {WalletMintMatch, WalletOperationState, WalletOperationType} from '@shared/generated.types';

/** Where receiving a token stands: pasting it, reviewing what it holds, or received */
type EcashReceiveTokenStep = 'paste' | 'review' | 'done';

/** Typing settles this long before the text is checked */
const CHECK_DELAY_MS = 300;
const WATCH_LOST = 'Lost the connection; the receive finishes on its own';
const ALREADY_CLAIMED = 'This token was already claimed.';

@Component({
	selector: 'orc-ecash-subsection-wallet-receive-token',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-receive-token.component.html',
	styleUrl: './ecash-subsection-wallet-receive-token.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashSubsectionWalletReceiveTokenComponent implements OnInit {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly motion = inject(FormPanelMotionService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly injector = inject(Injector);

	public readonly form = new FormGroup({
		token: new FormControl<string>('', {nonNullable: true}),
	});

	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();
	/** A token pasted elsewhere, which the field opens with */
	public readonly token = input<string | null>(null);

	public readonly methods = output<void>();
	public readonly received = output<EcashOperation>();

	public readonly step = signal<EcashReceiveTokenStep>('paste');
	public readonly checking = signal<boolean>(false);
	public readonly error = signal<string | null>(null);
	public readonly preview = signal<EcashReceiveTokenPreview | null>(null);
	public readonly receiving = signal<boolean>(false);
	public readonly failure = signal<string | null>(null);
	/** A receive whose watch dropped still runs, so it isn't offered again until another token is pasted */
	public readonly lost = signal<boolean>(false);
	public readonly operation = signal<EcashOperation | null>(null);
	/** The camera is open over the field, one level deeper */
	public readonly scanning = signal<boolean>(false);

	/** The token is the user's own unclaimed send, so receiving it takes it back */
	public readonly own = computed(() => !!this.preview()?.send_id);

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

	/** What receiving adds to the wallet besides the ecash, or that it takes the user's own token back */
	public readonly caption = computed(() => {
		if (this.own()) return 'Your unclaimed token. Receiving it takes it back.';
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
		return preview ? getEcashAmountText(preview.unit, this.landing()) : '';
	});

	/** What landed, once received */
	public readonly received_ecash = computed(() => {
		const operation = this.operation();
		return operation ? getEcashReceived(operation) : null;
	});

	/** The mint the ecash landed at, by its name once the wallet has it */
	public readonly received_mint = computed(
		() => this.mints().find((mint) => mint.id === this.operation()?.mint_id)?.display_name ?? this.mint_name(),
	);

	/** What the wallet now holds at that mint in the received unit, live from the wallet page */
	public readonly received_balance = computed(() => {
		const operation = this.operation();
		return operation ? getEcashMintBalance(this.balances(), operation.mint_id, operation.unit) : null;
	});

	private readonly payment_input = viewChild(EcashSubsectionWalletPaymentInputComponent);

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

	/** Opens on a token handed over from Pay to, checking it as if pasted */
	ngOnInit(): void {
		const token = this.token();
		if (token) this.form.controls.token.setValue(token);
	}

	/* *******************************************************
		Token
	******************************************************** */

	/** Editing the field drops what was found for the last text */
	private onToken(): void {
		this.preview.set(null);
		this.error.set(null);
		this.failure.set(null);
		this.lost.set(false);
		this.checking.set(false);
	}

	/** Asks the server what a token holds; text that isn't a token never reaches it */
	private check(text: string): Observable<EcashPreviewCheck<EcashReceiveTokenPreview>> {
		const token = findEcashToken(text);
		if (token === null) return of({preview: null, error: 'That is not an ecash token.'});
		this.checking.set(true);
		return checkEcashPreview(this.ecashService.previewReceiveToken(token));
	}

	/** Reviews a token that can still be received; otherwise says why on the field */
	private onChecked(check: EcashPreviewCheck<EcashReceiveTokenPreview>): void {
		this.checking.set(false);
		if (check.error !== null) return this.setError(check.error);
		if (check.preview.claimed) return this.setError(ALREADY_CLAIMED);
		this.preview.set(check.preview);
		this.motion.go('forward', () => this.step.set('review'));
	}

	/** Shows why the text can't be received, under the field */
	private setError(error: string): void {
		this.error.set(error);
		this.form.controls.token.setErrors({token: true});
		this.form.controls.token.markAsTouched();
	}

	/** Returns to the field from the review, focused for another paste */
	public onBack(): void {
		this.motion.go('back', () => this.step.set('paste'));
		afterNextRender(() => this.payment_input()?.focus(), {injector: this.injector});
	}

	/** Returns to the review of a token already checked */
	public onContinue(): void {
		if (this.preview() !== null) this.motion.go('forward', () => this.step.set('review'));
	}

	/* *******************************************************
		Scan
	******************************************************** */

	/** Opens the camera over the field */
	public onScan(): void {
		this.motion.go('forward', () => this.scanning.set(true));
	}

	/** Closes the camera, back to the field as it was, focus on the scan button that opened it */
	public onScanBack(): void {
		this.motion.go('back', () => this.scanning.set(false));
		afterNextRender(() => this.payment_input()?.focusScan(), {injector: this.injector});
	}

	/** Fills the field with what was scanned, back on it, where it's checked as if pasted */
	public onScanned(text: string): void {
		this.onScanBack();
		this.form.controls.token.setValue(text);
	}

	/* *******************************************************
		Receive
	******************************************************** */

	/** Receives the token, adding its mint or its URL to the wallet when the wallet doesn't have them; the panel closes telling the page a receive may still be running, until it lands or is refused */
	public onReceive(): void {
		const preview = this.preview();
		const token = findEcashToken(this.form.controls.token.value);
		if (!preview || !token || this.receiving() || this.lost()) return;
		this.motion.go('inplace', () => this.receiving.set(true));
		this.failure.set(null);
		this.panelRef.setResult(true);
		this.ecashService
			.receiveToken({token, add_mint: preview.mint.match !== WalletMintMatch.Url})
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

	/** Shows the receive once it settles, or the reclaim of the user's own token; their send claimed by someone first, or anything else, is a failure */
	private onSettled(operation: EcashOperation): void {
		const claimed_first = operation.type === WalletOperationType.Send && operation.state === WalletOperationState.Finalized;
		if (claimed_first) return this.onFailed(ALREADY_CLAIMED);
		if (isEcashOperationSettled(operation.state)) return this.onReceived(operation);
		this.onFailed(operation.error ?? 'Receive failed');
	}

	/** Lands on Received and tells the wallet page, which reloads what changed */
	private onReceived(operation: EcashOperation): void {
		this.motion.go('inplace', () => {
			this.operation.set(operation);
			this.receiving.set(false);
			this.step.set('done');
		});
		this.panelRef.setResult(false);
		this.received.emit(operation);
	}

	/** Unlocks the review, saying why in the panel with the server's or the mint's own message */
	private onFailed(message: string): void {
		this.motion.go('inplace', () => this.receiving.set(false));
		this.failure.set(message);
	}

	/** Says the receive finishes on its own, holding Receive until another token is pasted so it isn't tried twice */
	private onLost(): void {
		this.lost.set(true);
		this.onFailed(WATCH_LOST);
	}

	/** Closes the panel */
	public onDone(): void {
		this.panelRef.close();
	}
}

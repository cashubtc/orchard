/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	ElementRef,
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
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
import {EMPTY, Observable, Subject, catchError, filter, interval, map, startWith, switchMap, take, timer} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {getEcashTimeAgo} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
/* Shared Dependencies */
import {WalletOperationState} from '@shared/generated.types';

/** How the QR shows a long token: an animated run of parts, or one dense code */
type EcashSentTokenQrMode = 'animated' | 'single';

/** Longest token shown as one code from the start; longer ones play as an animated QR */
const STATIC_QR_MAX_LENGTH = 600;
/** Most characters one code carries, at low error correction */
const SINGLE_QR_MAX_LENGTH = 2953;
/** How long Copy reads Copied */
const COPIED_MS = 2000;
/** How often the shown time moves along */
const TIME_TICK_MS = 30_000;

@Component({
	selector: 'orc-ecash-general-sent-token',
	standalone: false,
	templateUrl: './ecash-general-sent-token.component.html',
	styleUrl: './ecash-general-sent-token.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralSentTokenComponent {
	private readonly ecashService = inject(EcashService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly clipboard = inject(Clipboard);
	private readonly motion = inject(FormPanelMotionService);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	public readonly can_share: boolean = typeof navigator.share === 'function';

	public readonly operation = input.required<EcashOperation>();
	public readonly mints = input.required<EcashMint[]>();

	public readonly changed = output<EcashOperation>();

	public readonly token = signal<string | null>(null);
	public readonly checking = signal<boolean>(false);
	public readonly copied = signal<boolean>(false);
	public readonly failure = signal<string | null>(null);
	/** Why the token couldn't be loaded; a check doesn't clear it */
	public readonly token_failure = signal<string | null>(null);
	public readonly qr_mode = signal<EcashSentTokenQrMode>('animated');

	/** The send as last seen, from the watch or a check */
	public readonly current = linkedSignal(() => this.operation());

	/** Someone redeemed the token, or what was left of it came back */
	public readonly settled = computed(() => this.current().state !== WalletOperationState.Pending);

	public readonly mint_name = computed(() => this.mints().find((mint) => mint.id === this.current().mint_id)?.display_name ?? '');

	/** Too long for one code at the usual density, so it starts animated and offers one dense code */
	public readonly long = computed(() => (this.token()?.length ?? 0) > STATIC_QR_MAX_LENGTH);
	public readonly single_fits = computed(() => (this.token()?.length ?? 0) <= SINGLE_QR_MAX_LENGTH);
	public readonly animated = computed(() => this.long() && (this.qr_mode() === 'animated' || !this.single_fits()));

	/** When the token was made, or claimed once it's settled */
	public readonly time_ago = computed(() => {
		const at = this.settled() ? this.current().updated_at : this.current().created_at;
		return getEcashTimeAgo(at, this.now()) ?? 'Just now';
	});

	private readonly now = toSignal(interval(TIME_TICK_MS).pipe(map(() => DateTime.now().toUnixInteger())), {
		initialValue: DateTime.now().toUnixInteger(),
	});

	private readonly copy_button = viewChild('copy_button', {read: ElementRef<HTMLButtonElement>});

	private readonly token_retry = new Subject<void>();

	/** Loads the token to show, again on request after a failure, and watches the send until it's claimed */
	constructor() {
		toObservable(this.operation)
			.pipe(
				switchMap((operation) =>
					this.token_retry.pipe(
						startWith(undefined),
						switchMap(() => this.loadToken(operation.id)),
					),
				),
				takeUntilDestroyed(),
			)
			.subscribe((token) => this.onToken(token));
		toObservable(this.operation)
			.pipe(
				switchMap((operation) =>
					this.ecashService.watchOperation(operation.id).pipe(
						filter((watched) => watched.state !== WalletOperationState.Pending),
						take(1),
						catchError(() => EMPTY),
					),
				),
				takeUntilDestroyed(),
			)
			.subscribe((watched) => this.onSettled(watched));
	}

	/* *******************************************************
		Token
	******************************************************** */

	/** Loads the token, saying why when it can't */
	private loadToken(operation_id: string): Observable<string> {
		this.token_failure.set(null);
		return this.ecashService.loadOperationToken(operation_id).pipe(
			catchError((error: unknown) => {
				this.token_failure.set(getRequestErrorDescription(error));
				return EMPTY;
			}),
		);
	}

	/** Loads the token again after it failed */
	public onRetryToken(): void {
		this.token_retry.next();
	}

	/** Shows the token, putting focus on Copy when the screen that made it took focus away with it */
	private onToken(token: string): void {
		this.token.set(token);
		afterNextRender(
			() => {
				if (document.activeElement === document.body) this.copy_button()?.nativeElement.focus();
			},
			{injector: this.injector},
		);
	}

	/** Asks the mint now whether the token was claimed, rather than waiting for the next check */
	public onCheck(): void {
		if (this.checking()) return;
		this.checking.set(true);
		this.failure.set(null);
		this.ecashService
			.checkSend(this.current().id)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (operation) => {
					this.checking.set(false);
					this.onSettled(operation);
				},
				error: (error: unknown) => {
					this.checking.set(false);
					this.failure.set(getRequestErrorDescription(error));
				},
			});
	}

	/** Shows a send once it leaves pending, telling the wallet page once */
	private onSettled(operation: EcashOperation): void {
		if (this.settled() || operation.state === WalletOperationState.Pending) return;
		this.motion.go('inplace', () => this.current.set(operation));
		this.changed.emit(operation);
	}

	/** Copies the token, reading Copied for a moment */
	public onCopy(): void {
		const token = this.token();
		if (!token || !this.clipboard.copy(token)) return;
		this.motion.go('inplace', () => this.copied.set(true));
		timer(COPIED_MS)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(() => this.motion.go('inplace', () => this.copied.set(false)));
	}

	/** Shows the token as an animated run of parts or as one dense code */
	public onQrMode(mode: EcashSentTokenQrMode): void {
		this.motion.go('inplace', () => this.qr_mode.set(mode));
	}

	/** Hands the token to the device's share sheet; closing the sheet without sharing is fine */
	public onShare(): void {
		const token = this.token();
		if (token) navigator.share({text: token}).catch(() => undefined);
	}

	/** Closes the panel */
	public onDone(): void {
		this.panelRef.close();
	}
}

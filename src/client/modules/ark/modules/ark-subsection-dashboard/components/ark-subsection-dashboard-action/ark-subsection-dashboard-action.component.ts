/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal} from '@angular/core';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup, Validators} from '@angular/forms';
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {Observable, map, startWith, timer} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
import {EventService} from '@client/modules/event/services/event/event.service';
import {EventData} from '@client/modules/event/classes/event-data.class';
import {getRequestErrorDescription, getRequestErrorMessage} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {ArkService} from '@client/modules/ark/services/ark/ark.service';
import {ArkInfo} from '@client/modules/ark/classes/ark-info.class';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
import {ArkAction, ArkActionResult} from '@client/modules/ark/types/ark.types';
import {parseArkSats} from '@client/modules/ark/helpers/ark.helpers';

/** What the dashboard hands the panel */
export type ArkActionPanelData = {
	action: ArkAction;
	info: ArkInfo | null;
	balance: ArkBalance | null;
};

/** How long Copied shows after a copy */
const COPIED_MS = 2000;

/** Panel titles by action */
const TITLES: Readonly<Record<ArkAction, string>> = {
	receive: 'Receive over Lightning',
	pay: 'Pay over Lightning',
	board: 'Board',
	send: 'Send on-chain',
	offboard: 'Offboard all',
};

/** Whole sats: digits only, at least 1 */
const SATS_VALIDATORS = [Validators.min(1), Validators.pattern(/^\d+$/)];

@Component({
	selector: 'orc-ark-subsection-dashboard-action',
	standalone: false,
	templateUrl: './ark-subsection-dashboard-action.component.html',
	styleUrl: './ark-subsection-dashboard-action.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardActionComponent implements OnInit {
	private readonly arkService = inject(ArkService);
	private readonly eventService = inject(EventService);
	private readonly panelRef = inject(FormPanelRef);
	private readonly clipboard = inject(Clipboard);
	private readonly destroyRef = inject(DestroyRef);
	public readonly data: ArkActionPanelData = inject(FORM_PANEL_DATA);

	public readonly action: ArkAction = this.data.action;
	public readonly title: string = TITLES[this.data.action];
	/** Confirmations the Ark server wants before a board is usable */
	public readonly board_confirmations: number = this.data.info?.required_board_confirmations ?? 1;
	/** A board needs confirmed on-chain funds; when the balance is unknown the wallet decides */
	public readonly board_blocked: boolean =
		this.data.action === 'board' && this.data.balance !== null && this.data.balance.onchain_confirmed_sat <= 0;
	public readonly form = new FormGroup({
		amount: new FormControl<number | null>(null, this.amountValidators()),
		destination: new FormControl<string>('', this.destinationValidators()),
		description: new FormControl<string>(''),
	});

	public readonly submitting = signal<boolean>(false);
	/** Offboarding asks once more before it moves every VTXO */
	public readonly confirming = signal<boolean>(false);
	/** The invoice a receive created */
	public readonly invoice = signal<string | null>(null);
	/** The on-chain address a board is funded at */
	public readonly address = signal<string | null>(null);
	public readonly address_error = signal<string | null>(null);
	/** What was last copied, reading Copied for a moment */
	public readonly copied = signal<string | null>(null);

	public readonly form_valid = toSignal(this.formValid(), {initialValue: this.form.valid});
	public readonly amount = toSignal(this.form.controls.amount.valueChanges.pipe(map((value) => parseArkSats(value))), {
		initialValue: null,
	});

	public readonly can_submit = computed(() => this.form_valid() && !this.submitting() && this.invoice() === null && !this.board_blocked);

	/** The submit button's label for the action and its state */
	public readonly submit_label = computed(() => {
		const submitting = this.submitting();
		switch (this.action) {
			case 'receive':
				return submitting ? 'Creating invoice…' : 'Create invoice';
			case 'pay':
				return submitting ? 'Paying…' : 'Pay';
			case 'board':
				if (submitting) return 'Boarding…';
				return this.amount() === null ? 'Board all on-chain funds' : 'Board';
			case 'send':
				return submitting ? 'Sending…' : 'Send';
			case 'offboard':
				if (submitting) return 'Offboarding…';
				return this.confirming() ? 'Confirm offboard' : 'Offboard all';
		}
	});

	ngOnInit(): void {
		if (this.action === 'board') this.loadAddress();
	}

	/* *******************************************************
		Form
	******************************************************** */

	/** The amount is required to receive and to send; elsewhere it is optional */
	private amountValidators() {
		return this.data.action === 'receive' || this.data.action === 'send' ? [Validators.required, ...SATS_VALIDATORS] : SATS_VALIDATORS;
	}

	/** A destination is required to pay and to send; offboarding to the wallet's own address needs none */
	private destinationValidators() {
		return this.data.action === 'pay' || this.data.action === 'send' ? [Validators.required] : [];
	}

	/** Whether the form is valid, as it changes */
	private formValid(): Observable<boolean> {
		return this.form.statusChanges.pipe(
			startWith(this.form.status),
			map((status) => status === 'VALID'),
		);
	}

	/** The trimmed destination, or null when blank */
	private destination(): string | null {
		return this.form.controls.destination.value?.trim() || null;
	}

	/* *******************************************************
		Data
	******************************************************** */

	/** Gets a fresh on-chain address to fund the board with */
	private loadAddress(): void {
		this.address_error.set(null);
		this.arkService
			.createOnchainAddress()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (address) => this.address.set(address),
				error: (error: unknown) => this.address_error.set(getRequestErrorDescription(error)),
			});
	}

	/* *******************************************************
		Actions
	******************************************************** */

	/** Runs the action; offboarding asks for a confirmation first */
	public onSubmit(): void {
		if (!this.can_submit()) return;
		if (this.action === 'offboard' && !this.confirming()) {
			this.confirming.set(true);
			return;
		}
		this.submitting.set(true);
		this.form.disable({emitEvent: false});
		this.eventService.registerEvent(new EventData({type: 'SAVING'}));
		this.request()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (result) => this.onSuccess(result),
				error: (error: unknown) => this.onError(error),
			});
	}

	/** Steps back from the offboard confirmation */
	public onCancelConfirm(): void {
		this.confirming.set(false);
	}

	/** Copies a value, reading Copied for a moment */
	public onCopy(value: string | null): void {
		if (!value || !this.clipboard.copy(value)) return;
		this.copied.set(value);
		timer(COPIED_MS)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(() => this.copied.set(null));
	}

	/** Closes the panel */
	public onDone(): void {
		this.panelRef.close();
	}

	/** The wallet request for the action, as the result handed back to the dashboard */
	private request(): Observable<ArkActionResult> {
		const amount = this.amount();
		const destination = this.destination();
		switch (this.action) {
			case 'receive':
				return this.arkService
					.createLightningInvoice(amount ?? 0, this.form.controls.description.value?.trim() || null)
					.pipe(map((invoice) => ({action: this.action, value: invoice})));
			case 'pay':
				return this.arkService
					.payLightning(destination ?? '', amount)
					.pipe(map((payment) => ({action: this.action, value: payment.message})));
			case 'board':
				return this.arkService
					.board(amount)
					.pipe(map((board) => ({action: this.action, value: `${board.amount_sat} sats, funding txid ${board.funding_txid}`})));
			case 'send':
				return this.arkService
					.sendOnchain(destination ?? '', amount ?? 0)
					.pipe(map((txid) => ({action: this.action, value: txid})));
			case 'offboard':
				return this.arkService.offboardAll(destination).pipe(map((txid) => ({action: this.action, value: txid})));
		}
	}

	/** A receive shows its invoice in the panel; every other action closes with a toast that carries its result */
	private onSuccess(result: ArkActionResult): void {
		this.submitting.set(false);
		this.panelRef.setResult(result);
		if (result.action === 'receive') {
			this.invoice.set(result.value);
			this.eventService.registerEvent(new EventData({type: 'SUCCESS', message: 'Invoice created'}));
			return;
		}
		this.eventService.registerEvent(new EventData({type: 'SUCCESS', message: this.successMessage(result)}));
		this.panelRef.close();
	}

	/** Unlocks the form and toasts the error, barkd's own text included */
	private onError(error: unknown): void {
		this.submitting.set(false);
		this.confirming.set(false);
		this.form.enable({emitEvent: false});
		const message = getRequestErrorMessage(error);
		if (message) this.eventService.registerEvent(new EventData({type: 'ERROR', message}));
	}

	/** The toast for an accepted action */
	private successMessage(result: ArkActionResult): string {
		switch (result.action) {
			case 'pay':
				return `Payment sent: ${result.value}`;
			case 'board':
				return `Board started: ${result.value}`;
			case 'send':
				return `Sent on-chain: ${result.value}`;
			case 'offboard':
				return `Offboard started: ${result.value}`;
			default:
				return result.value;
		}
	}
}

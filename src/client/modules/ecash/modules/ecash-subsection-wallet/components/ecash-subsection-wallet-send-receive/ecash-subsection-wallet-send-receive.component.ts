/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, inject, signal, untracked} from '@angular/core';
/* Application Dependencies */
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
/* Native Dependencies */
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {EcashDirection} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
import {EcashPayMethod} from '@client/modules/ecash/modules/ecash-subsection-wallet/classes/ecash-pay-method.class';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-subsection-wallet/constants/ecash-subsection-wallet.constants';
import {
	getEcashMintBalance,
	pickEcashPaySource,
	pickEcashReceiveTarget,
	pickEcashSendSource,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {
	EcashMethod,
	EcashMethodDisplay,
	EcashSendReceivePanelData,
	EcashSendSource,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/** One row of the method list */
type EcashMethodOption = {
	method: EcashMethod;
	display: EcashMethodDisplay;
	description: string;
};

/** The methods a payment can be made by */
const ECASH_PAY_METHODS: EcashMethod[] = EcashPayMethod.kinds;

/** The methods each way, in the order the list shows them; the first offered is where the panel opens */
const ECASH_PANEL_METHODS: Record<EcashDirection, EcashMethod[]> = {
	receive: ['ecash', 'bolt11', 'bolt12', 'onchain'],
	send: ['auto', 'ecash', ...ECASH_PAY_METHODS],
};

@Component({
	selector: 'orc-ecash-subsection-wallet-send-receive',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-send-receive.component.html',
	styleUrl: './ecash-subsection-wallet-send-receive.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashSubsectionWalletSendReceiveComponent {
	private readonly motion = inject(FormPanelMotionService);

	public readonly data: EcashSendReceivePanelData = inject(FORM_PANEL_DATA);

	public readonly methods_title: string = this.data.direction === 'receive' ? 'Receive with' : 'Send with';

	/** Where a send starts, as the panel opens; one without a public URL can't make tokens, and null means no ecash */
	public readonly send_start: EcashSendSource | null =
		this.data.direction === 'send' ? pickEcashSendSource(this.data.mints(), this.data.balances(), this.data.unit) : null;

	/** Where a payment starts, as the panel opens: the mint holding the most that can pay out */
	public readonly pay_start: EcashSendSource | null =
		this.data.direction === 'send'
			? pickEcashPaySource(this.data.mints(), this.data.balances(), this.data.unit, ECASH_PAY_METHODS)
			: null;

	/** Opens on the first method offered; a send reopened from activity, on its token */
	public readonly method = signal<EcashMethod>(
		this.data.sent ? 'ecash' : (ECASH_PANEL_METHODS[this.data.direction].find((method) => this.offers(method)) ?? 'ecash'),
	);
	public readonly picking = signal<boolean>(false);
	public readonly sent = signal<EcashOperation | null>(this.data.sent);
	/** The quote just made, shown one level deeper */
	public readonly quote = signal<EcashMintQuote | null>(null);

	/** The methods each way that the wallet's mints offer */
	public readonly options = computed((): EcashMethodOption[] =>
		ECASH_PANEL_METHODS[this.data.direction]
			.filter((method) => this.offers(method))
			.map((method) => ({
				method,
				display: ECASH_METHOD_DISPLAY[method],
				description: ECASH_METHOD_DISPLAY[method][this.data.direction] ?? '',
			})),
	);

	/** What the starting mint holds in its unit */
	public readonly start_balance = computed(() => {
		const start = this.send_start;
		return start ? getEcashMintBalance(this.data.balances(), start.mint.id, start.unit) : null;
	});

	/** The method takes payment after payment, so receiving opens on its latest quote rather than a form */
	public readonly reusable = computed(() => ECASH_METHOD_DISPLAY[this.method()].reusable);

	/** The methods a payment is made by: the one picked, or each one auto detects */
	public readonly pay_kinds = computed((): EcashMethod[] =>
		this.method() === 'auto' ? ECASH_PAY_METHODS.filter((method) => this.offers(method)) : [this.method()],
	);

	/** Where a receive by a payment method lands, picked as the method is chosen so a balance changing mid-receive doesn't move it */
	public readonly receive_target = computed(() => {
		const method = this.method();
		if (this.data.direction !== 'receive' || method === 'ecash') return null;
		return untracked(() => pickEcashReceiveTarget(this.data.mints(), this.data.balances(), this.data.unit, method));
	});

	/* *******************************************************
		Actions
	******************************************************** */

	/** Opens the method list, one level deeper */
	public onMethods(): void {
		this.motion.go('forward', () => this.picking.set(true));
	}

	/** Closes the method list, back to the screen under it */
	public onCloseMethods(): void {
		this.motion.go('back', () => this.picking.set(false));
	}

	/** Switches to a method from the list, back to its first screen */
	public onPick(method: EcashMethod): void {
		this.motion.go('back', () => {
			this.method.set(method);
			this.picking.set(false);
		});
	}

	/** Shows the token just made, one level deeper, and tells the wallet page its ecash moved */
	public onSent(operation: EcashOperation): void {
		this.motion.go('forward', () => this.sent.set(operation));
		this.data.changed(operation);
	}

	/** Shows the quote just made, one level deeper, and has the wallet page follow it */
	public onQuoted(quote: EcashMintQuote): void {
		this.motion.go('forward', () => this.quote.set(quote));
		this.data.quoted(quote);
	}

	/** Leaves the quote for the form under it, which kept what was entered */
	public onQuoteBack(): void {
		this.motion.go('back', () => this.quote.set(null));
	}

	/* *******************************************************
		Offer
	******************************************************** */

	/** Whether the panel offers the method: tokens always, auto once any payment method is, a payment method once a mint receives by it or holds ecash it pays out by it */
	private offers(method: EcashMethod): boolean {
		if (method === 'ecash') return true;
		if (method === 'auto') return ECASH_PAY_METHODS.some((pay) => this.offers(pay));
		if (this.data.direction === 'receive') return this.data.mints().some((mint) => mint.getMintUnits(method).length > 0);
		return pickEcashPaySource(this.data.mints(), this.data.balances(), this.data.unit, [method]) !== null;
	}
}

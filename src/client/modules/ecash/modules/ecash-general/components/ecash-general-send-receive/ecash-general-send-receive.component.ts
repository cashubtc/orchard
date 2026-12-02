/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
/* Application Dependencies */
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
/* Native Dependencies */
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
import {getEcashMintBalance, pickEcashSendSource} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
import {
	EcashDirection,
	EcashMethod,
	EcashMethodDisplay,
	EcashSendReceivePanelData,
	EcashSendSource,
} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

/** One row of the method list */
type EcashMethodOption = {
	method: EcashMethod;
	display: EcashMethodDisplay;
	description: string;
};

/** The methods each way, in the order the list shows them; the first is where the panel opens */
const ECASH_PANEL_METHODS: Record<EcashDirection, EcashMethod[]> = {
	receive: ['ecash'],
	send: ['ecash'],
};

@Component({
	selector: 'orc-ecash-general-send-receive',
	standalone: false,
	templateUrl: './ecash-general-send-receive.component.html',
	styleUrl: './ecash-general-send-receive.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashGeneralSendReceiveComponent {
	private readonly motion = inject(FormPanelMotionService);

	public readonly data: EcashSendReceivePanelData = inject(FORM_PANEL_DATA);

	public readonly methods_title: string = this.data.direction === 'receive' ? 'Receive with' : 'Send with';
	public readonly methods_caption: string | null = this.data.direction === 'receive' ? 'How the other side pays you.' : null;
	public readonly options: EcashMethodOption[] = ECASH_PANEL_METHODS[this.data.direction].map((method) => ({
		method,
		display: ECASH_METHOD_DISPLAY[method],
		description: ECASH_METHOD_DISPLAY[method][this.data.direction] ?? '',
	}));

	/** Where a send starts, as the panel opens; one without a public URL can't make tokens, and null means no ecash */
	public readonly send_start: EcashSendSource | null =
		this.data.direction === 'send' ? pickEcashSendSource(this.data.mints(), this.data.balances(), this.data.unit) : null;

	public readonly method = signal<EcashMethod>(ECASH_PANEL_METHODS[this.data.direction][0]);
	public readonly picking = signal<boolean>(false);
	public readonly sent = signal<EcashOperation | null>(this.data.sent);

	/** What the starting mint holds in its unit */
	public readonly start_balance = computed(() => {
		const start = this.send_start;
		return start ? getEcashMintBalance(this.data.balances(), start.mint.id, start.unit) : null;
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
}

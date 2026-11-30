/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
/* Application Dependencies */
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
/* Native Dependencies */
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
import {
	EcashDirection,
	EcashMethod,
	EcashMethodDisplay,
	EcashSendReceivePanelData,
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
})
export class EcashGeneralSendReceiveComponent {
	public readonly data: EcashSendReceivePanelData = inject(FORM_PANEL_DATA);

	public readonly methods_title: string = this.data.direction === 'receive' ? 'Receive with' : 'Send with';
	public readonly options: EcashMethodOption[] = ECASH_PANEL_METHODS[this.data.direction].map((method) => ({
		method,
		display: ECASH_METHOD_DISPLAY[method],
		description: ECASH_METHOD_DISPLAY[method][this.data.direction] ?? '',
	}));

	public readonly method = signal<EcashMethod>(ECASH_PANEL_METHODS[this.data.direction][0]);
	public readonly picking = signal<boolean>(false);

	/* *******************************************************
		Actions
	******************************************************** */

	/** Switches to a method from the list, back to its first screen */
	public onPick(method: EcashMethod): void {
		this.method.set(method);
		this.picking.set(false);
	}
}

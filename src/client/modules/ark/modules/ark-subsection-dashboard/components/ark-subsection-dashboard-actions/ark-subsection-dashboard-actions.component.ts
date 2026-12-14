/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
/* Application Dependencies */
import {DeviceType} from '@client/modules/layout/types/device.types';
/* Native Dependencies */
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
import {ArkAction} from '@client/modules/ark/types/ark.types';

/** A button in the actions card */
type ArkActionButton = {
	action: ArkAction;
	icon: string;
	name: string;
	short_name: string;
	detail: string;
	/** Why the action can't run now, or null when it can */
	blocked: string | null;
};

@Component({
	selector: 'orc-ark-subsection-dashboard-actions',
	standalone: false,
	templateUrl: './ark-subsection-dashboard-actions.component.html',
	styleUrl: './ark-subsection-dashboard-actions.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardActionsComponent {
	public readonly balance = input.required<ArkBalance | null>();
	public readonly device_type = input.required<DeviceType>();

	public readonly action = output<ArkAction>();

	/** Phones show the actions as a grid of compact tiles */
	public readonly tiles = computed(() => this.device_type() === 'mobile');

	/** The actions, with spending ones held back while there is nothing off-chain to spend */
	public readonly buttons = computed((): ArkActionButton[] => {
		const balance = this.balance();
		const nothing_to_spend = balance !== null && balance.spendable_sat <= 0 ? 'No spendable off-chain balance' : null;
		return [
			{
				action: 'receive',
				icon: 'call_received',
				name: 'Receive over Lightning',
				short_name: 'Receive',
				detail: 'Create an invoice paid into Ark',
				blocked: null,
			},
			{
				action: 'pay',
				icon: 'call_made',
				name: 'Pay over Lightning',
				short_name: 'Pay',
				detail: 'Invoice, offer or lightning address',
				blocked: nothing_to_spend,
			},
			{
				action: 'board',
				icon: 'add_circle',
				name: 'Board',
				short_name: 'Board',
				detail: 'Move on-chain funds into Ark',
				blocked: null,
			},
			{
				action: 'send',
				icon: 'currency_bitcoin',
				name: 'Send on-chain',
				short_name: 'Send',
				detail: 'Pay a bitcoin address from Ark',
				blocked: nothing_to_spend,
			},
			{
				action: 'offboard',
				icon: 'logout',
				name: 'Offboard all',
				short_name: 'Offboard',
				detail: 'Move every VTXO back on-chain',
				blocked: nothing_to_spend,
			},
		];
	});
}

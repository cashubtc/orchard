/* Application Dependencies */
import {getArkMovementLabel} from '@client/modules/ark/helpers/ark.helpers';
/* Shared Dependencies */
import {OrchardArkMovement, OrchardArkMovementDestination} from '@shared/generated.types';

export class ArkMovement implements OrchardArkMovement {
	public id: number;
	public status: string;
	public subsystem: string;
	public kind: string;
	public intended_balance_sat: number;
	public effective_balance_sat: number;
	public offchain_fee_sat: number;
	public sent_to: OrchardArkMovementDestination[];
	public received_on: OrchardArkMovementDestination[];
	public input_vtxo_count: number;
	public output_vtxo_count: number;
	public created_at: number;
	public completed_at: number | null;

	/** A friendly name for what the movement did, e.g. Lightning receive */
	public readonly label: string;

	constructor(oam: OrchardArkMovement) {
		this.id = oam.id;
		this.status = oam.status;
		this.subsystem = oam.subsystem;
		this.kind = oam.kind;
		this.intended_balance_sat = oam.intended_balance_sat;
		this.effective_balance_sat = oam.effective_balance_sat;
		this.offchain_fee_sat = oam.offchain_fee_sat;
		this.sent_to = oam.sent_to ?? [];
		this.received_on = oam.received_on ?? [];
		this.input_vtxo_count = oam.input_vtxo_count;
		this.output_vtxo_count = oam.output_vtxo_count;
		this.created_at = oam.created_at;
		this.completed_at = oam.completed_at ?? null;
		this.label = getArkMovementLabel(oam.subsystem, oam.kind);
	}
}

/* Shared Dependencies */
import {OrchardArkVtxo} from '@shared/generated.types';

export class ArkVtxo implements OrchardArkVtxo {
	public id: string;
	public amount_sat: number;
	public expiry_height: number;
	public exit_depth: number | null;
	public state: string;
	public policy_type: string;

	constructor(oav: OrchardArkVtxo) {
		this.id = oav.id;
		this.amount_sat = oav.amount_sat;
		this.expiry_height = oav.expiry_height;
		this.exit_depth = oav.exit_depth ?? null;
		this.state = oav.state;
		this.policy_type = oav.policy_type;
	}
}

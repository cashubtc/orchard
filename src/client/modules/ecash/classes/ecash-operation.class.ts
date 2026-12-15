import {OrchardEcashOperation, WalletOperationState, WalletOperationType} from '@shared/generated.types';

export class EcashOperation implements OrchardEcashOperation {
	id: string;
	mint_id: string;
	type: WalletOperationType;
	state: WalletOperationState;
	method: string | null;
	unit: string;
	amount: number;
	memo: string | null;
	error: string | null;
	request: string | null;
	expiry: number | null;
	fee: number | null;
	fee_reserve: number | null;
	payment_proof: string | null;
	confirmations: number | null;
	reclaimed: number | null;
	claimed: number | null;
	created_at: number;
	updated_at: number;

	/** Whether it has ended: finished, taken back or failed */
	public get ended(): boolean {
		return [WalletOperationState.Finalized, WalletOperationState.Reclaimed, WalletOperationState.Failed].includes(this.state);
	}

	constructor(oeo: OrchardEcashOperation) {
		this.id = oeo.id;
		this.mint_id = oeo.mint_id;
		this.type = oeo.type;
		this.state = oeo.state;
		this.method = oeo.method ?? null;
		this.unit = oeo.unit;
		this.amount = oeo.amount;
		this.memo = oeo.memo ?? null;
		this.error = oeo.error ?? null;
		this.request = oeo.request ?? null;
		this.expiry = oeo.expiry ?? null;
		this.fee = oeo.fee ?? null;
		this.fee_reserve = oeo.fee_reserve ?? null;
		this.payment_proof = oeo.payment_proof ?? null;
		this.confirmations = oeo.confirmations ?? null;
		this.reclaimed = oeo.reclaimed ?? null;
		this.claimed = oeo.claimed ?? null;
		this.created_at = oeo.created_at;
		this.updated_at = oeo.updated_at;
	}
}

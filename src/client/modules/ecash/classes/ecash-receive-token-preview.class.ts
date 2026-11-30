/* Native Dependencies */
import {EcashMintLookup} from '@client/modules/ecash/classes/ecash-mint-lookup.class';
/* Shared Dependencies */
import {OrchardEcashReceiveTokenPreview} from '@shared/generated.types';

export class EcashReceiveTokenPreview implements OrchardEcashReceiveTokenPreview {
	amount: number;
	fee: number;
	unit: string;
	memo: string | null;
	claimed: boolean;
	mint: EcashMintLookup;

	constructor(oertp: OrchardEcashReceiveTokenPreview) {
		this.amount = oertp.amount;
		this.fee = oertp.fee;
		this.unit = oertp.unit;
		this.memo = oertp.memo ?? null;
		this.claimed = oertp.claimed;
		this.mint = new EcashMintLookup(oertp.mint);
	}
}

/* Shared Dependencies */
import {OrchardEcashSendTokenPreview} from '@shared/generated.types';

export class EcashSendTokenPreview implements OrchardEcashSendTokenPreview {
	amount: number;
	fee: number;
	total: number;
	sufficient: boolean;
	balance: number;

	constructor(oestp: OrchardEcashSendTokenPreview) {
		this.amount = oestp.amount;
		this.fee = oestp.fee;
		this.total = oestp.total;
		this.sufficient = oestp.sufficient;
		this.balance = oestp.balance;
	}
}

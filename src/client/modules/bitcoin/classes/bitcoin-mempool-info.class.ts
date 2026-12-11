import {OrchardBitcoinMempoolInfo} from '@shared/generated.types';

export class BitcoinMempoolInfo implements OrchardBitcoinMempoolInfo {
	public bytes: number;

	constructor(info: OrchardBitcoinMempoolInfo) {
		this.bytes = info.bytes;
	}
}

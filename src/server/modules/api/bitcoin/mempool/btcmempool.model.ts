/* Core Dependencies */
import {Field, Float, ObjectType} from '@nestjs/graphql';
/* Application Dependencies */
import type {BitcoinMempoolInfo} from '#server/modules/bitcoin/rpc/btcrpc.types';

@ObjectType({description: 'Bitcoin mempool summary'})
export class OrchardBitcoinMempoolInfo {
	@Field(() => Float, {description: 'Total virtual size of all mempool transactions in vbytes'})
	bytes: number;

	constructor(info: BitcoinMempoolInfo) {
		this.bytes = info.bytes;
	}
}

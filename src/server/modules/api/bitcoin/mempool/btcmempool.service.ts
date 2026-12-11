/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Application Dependencies */
import {BitcoinRpcService} from '#server/modules/bitcoin/rpc/btcrpc.service';
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
/* Local Dependencies */
import {OrchardBitcoinMempoolInfo} from './btcmempool.model.js';

@Injectable()
export class BitcoinMempoolService {
	private readonly logger = new Logger(BitcoinMempoolService.name);

	constructor(
		private bitcoinRpcService: BitcoinRpcService,
		private errorService: ErrorService,
	) {}

	public async getBitcoinMempoolInfo(tag: string = 'GET { bitcoin_mempool_info }'): Promise<OrchardBitcoinMempoolInfo> {
		try {
			const info = await this.bitcoinRpcService.getBitcoinMempoolInfo();
			return new OrchardBitcoinMempoolInfo(info);
		} catch (error) {
			const orchard_error = this.errorService.resolveError(this.logger, error, tag, {
				errord: OrchardErrorCode.BitcoinRPCError,
			});
			throw new OrchardApiError(orchard_error);
		}
	}
}
